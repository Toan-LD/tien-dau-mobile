import type { SupabaseClient } from "@supabase/supabase-js";
import { vietnamToday } from "../_shared/periods.ts";
import type { CategoryRef } from "../_shared/types.ts";
import type { ChatModel, ChatTurn } from "./agent.ts";
import { GIVE_UP_REPLY, runAgent } from "./agent.ts";
import { fetchCategories, fetchTransactions } from "./data.ts";
import { buildSystemPrompt } from "./system-prompt.ts";
import type { CardState, ProposedDraft } from "./tools.ts";
import { replyForDraftsOnly, runTool } from "./tools.ts";

const MAX_QUESTION_LENGTH = 500;
const MAX_HISTORY_TURNS = 10;
const MAX_HISTORY_CONTENT_LENGTH = 2000;
export const MAX_CARDS = 20;

const CARD_STATUSES = ["open", "saved", "dismissed", "replaced"];

export type AuthenticatedUser = { userId: string; client: SupabaseClient };

export type HandlerDependencies = {
    authenticate(request: Request): Promise<AuthenticatedUser | null>;
    consumeQuota(userId: string): Promise<number>;
    model: ChatModel;
    now(): Date;
    timeoutMilliseconds: number;
};

type ChatInput = {
    question: string;
    history: ChatTurn[];
    cards: CardState[];
    stream: boolean;
};
type ChatAnswer = { reply: string; drafts: ProposedDraft[] };

type StreamEvent =
    | { type: "delta"; text: string }
    | { type: "restart" }
    | ({ type: "done"; remaining: number } & ChatAnswer)
    | { type: "error"; error: "timeout" | "server_error" };

type TextListener = {
    onTextDelta(text: string): void;
    onTextDiscarded(): void;
};

function jsonResponse(status: number, body: unknown): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
    });
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseTurn(value: unknown): ChatTurn | null {
    if (!isRecord(value)) return null;
    const { role, content } = value;
    if (role !== "user" && role !== "assistant") return null;
    if (typeof content !== "string") return null;
    return { role, content: content.slice(0, MAX_HISTORY_CONTENT_LENGTH) };
}

function parseCard(value: unknown): CardState | null {
    if (!isRecord(value)) return null;
    const { number, status } = value;
    if (typeof number !== "number" || !Number.isInteger(number) || number < 1) {
        return null;
    }
    if (!CARD_STATUSES.includes(status as string)) return null;
    return { number, status } as CardState;
}

function parseList<Item>(
    values: unknown[],
    parseItem: (value: unknown) => Item | null,
): Item[] | null {
    const items = values.map(parseItem);
    return items.includes(null) ? null : (items as Item[]);
}

async function readInput(request: Request): Promise<ChatInput | null> {
    if (request.method !== "POST") return null;
    let body: unknown;
    try {
        body = await request.json();
    } catch {
        return null;
    }
    if (!isRecord(body) || typeof body.question !== "string") return null;
    const question = body.question.trim();
    if (question.length === 0 || question.length > MAX_QUESTION_LENGTH) {
        return null;
    }
    if (!Array.isArray(body.history)) return null;
    const history = parseList(body.history, parseTurn);
    if (body.cards !== undefined && !Array.isArray(body.cards)) return null;
    const cards = parseList(body.cards ?? [], parseCard);
    if (!history || !cards) return null;
    return {
        question,
        history: history.slice(-MAX_HISTORY_TURNS),
        cards: cards.slice(-MAX_CARDS),
        stream: body.stream === true,
    };
}

function describeError(error: unknown): string {
    if (error instanceof Error) return `${error.name}: ${error.message}`;
    if (typeof error === "string") return error;
    if (isRecord(error) && typeof error.message === "string") {
        return error.message;
    }
    return `non-Error value (${typeof error})`;
}

export function createHandler(
    dependencies: HandlerDependencies,
): (request: Request) => Promise<Response> {
    async function answer(
        user: AuthenticatedUser,
        categories: CategoryRef[],
        input: ChatInput,
        controller: AbortController,
        listener?: TextListener,
    ): Promise<ChatAnswer> {
        const today = vietnamToday(dependencies.now());
        const drafts: ProposedDraft[] = [];
        const toolContext = {
            today,
            categories,
            cards: input.cards,
            drafts,
            loadTransactions: (start: string, end: string) =>
                fetchTransactions(user.client, start, end),
        };
        let timer: ReturnType<typeof setTimeout> | undefined;
        const timeout = new Promise<never>((_resolve, reject) => {
            timer = setTimeout(() => {
                controller.abort();
                reject(controller.signal.reason);
            }, dependencies.timeoutMilliseconds);
        });
        try {
            const reply = await Promise.race([
                runAgent({
                    model: dependencies.model,
                    system: buildSystemPrompt({ today, categories }),
                    history: input.history,
                    question: input.question,
                    runTool: (name, argumentsJson) =>
                        runTool(name, argumentsJson, toolContext),
                    replyAfterTools: replyForDraftsOnly,
                    onTextDelta: listener?.onTextDelta,
                    onTextDiscarded: listener?.onTextDiscarded,
                    signal: controller.signal,
                }),
                timeout,
            ]);
            return { reply, drafts: reply === GIVE_UP_REPLY ? [] : drafts };
        } finally {
            clearTimeout(timer);
        }
    }

    function streamAnswer(
        produceAnswer: (listener: TextListener) => Promise<ChatAnswer>,
        remaining: number,
        controller: AbortController,
    ): Response {
        const encoder = new TextEncoder();
        let open = true;
        const body = new ReadableStream<Uint8Array>({
            async start(streamController) {
                const send = (event: StreamEvent) => {
                    if (!open) return;
                    streamController.enqueue(
                        encoder.encode(`data: ${JSON.stringify(event)}\n\n`),
                    );
                };
                try {
                    const answered = await produceAnswer({
                        onTextDelta: (text) => send({ type: "delta", text }),
                        onTextDiscarded: () => send({ type: "restart" }),
                    });
                    send({ type: "done", ...answered, remaining });
                } catch (error) {
                    if (controller.signal.aborted) {
                        send({ type: "error", error: "timeout" });
                    } else {
                        console.error("chat failed:", describeError(error));
                        send({ type: "error", error: "server_error" });
                    }
                }
                if (open) streamController.close();
                open = false;
            },
            cancel() {
                open = false;
                controller.abort();
            },
        });
        return new Response(body, {
            status: 200,
            headers: {
                "Content-Type": "text/event-stream",
                "Cache-Control": "no-cache",
            },
        });
    }

    return async (request) => {
        const controller = new AbortController();
        try {
            const user = await dependencies.authenticate(request);
            if (!user) return jsonResponse(401, { error: "unauthorized" });

            const input = await readInput(request);
            if (!input) return jsonResponse(400, { error: "bad_request" });

            const [remaining, categories] = await Promise.all([
                dependencies.consumeQuota(user.userId),
                fetchCategories(user.client),
            ]);
            if (remaining < 0) {
                return jsonResponse(429, { error: "quota_exceeded" });
            }

            if (input.stream) {
                return streamAnswer(
                    (listener) =>
                        answer(user, categories, input, controller, listener),
                    remaining,
                    controller,
                );
            }
            const answered = await answer(user, categories, input, controller);
            return jsonResponse(200, { ...answered, remaining });
        } catch (error) {
            if (controller.signal.aborted) {
                return jsonResponse(504, { error: "timeout" });
            }
            console.error("chat failed:", describeError(error));
            return jsonResponse(500, { error: "server_error" });
        }
    };
}
