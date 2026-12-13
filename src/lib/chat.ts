import { fetch } from "expo/fetch";

import { createStreamEventReader } from "@/lib/chat-stream";
import { MAX_AMOUNT } from "@/lib/money";
import { chatFunctionUrl, supabase, supabaseKey } from "@/lib/supabase";

export const CHAT_REQUEST_TIMEOUT_MILLISECONDS = 40_000;

export type ChatTurn = { role: "user" | "assistant"; content: string };

export type ChatDraft = {
    type: "expense" | "income";
    amount: number;
    categoryId: string;
    categoryName: string;
    date: string;
    note: string | null;
    replaces: number | null;
};

export type CardState = {
    number: number;
    status: "open" | "saved" | "dismissed" | "replaced";
};

export type ChatErrorKind = "network" | "quota" | "server";

export type AskResult =
    | { ok: true; reply: string; remaining: number; drafts: ChatDraft[] }
    | { ok: false; kind: ChatErrorKind };

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isPositiveInteger(value: unknown): value is number {
    return typeof value === "number" && Number.isInteger(value) && value > 0;
}

function parseDraft(value: unknown): ChatDraft | null {
    if (typeof value !== "object" || value === null) return null;
    const record = value as Record<string, unknown>;
    const { type, amount, categoryId, categoryName, date, note, replaces } =
        record;
    if (type !== "expense" && type !== "income") return null;
    if (!isPositiveInteger(amount) || amount > MAX_AMOUNT) return null;
    if (typeof categoryId !== "string" || categoryId === "") return null;
    if (typeof categoryName !== "string") return null;
    if (typeof date !== "string" || !DATE_PATTERN.test(date)) return null;
    if (note !== null && typeof note !== "string") return null;
    if (replaces !== null && !isPositiveInteger(replaces)) return null;
    return { type, amount, categoryId, categoryName, date, note, replaces };
}

export function parseDrafts(value: unknown): ChatDraft[] {
    if (!Array.isArray(value)) return [];
    return value
        .map(parseDraft)
        .filter((draft): draft is ChatDraft => draft !== null);
}

export function cleanReply(text: string): string {
    return text
        .replace(/\*\*|__/g, "")
        .replace(/^#+\s*/gm, "")
        .replace(/^\* /gm, "- ")
        .trim();
}

type ResponseBody = {
    getReader(): {
        read(): Promise<{ done: boolean; value?: Uint8Array }>;
    };
};

function answerFrom(body: {
    reply: string;
    remaining: number;
    drafts?: unknown;
}): AskResult {
    return {
        ok: true,
        reply: cleanReply(body.reply),
        remaining: body.remaining,
        drafts: parseDrafts(body.drafts),
    };
}

async function readStreamedAnswer(
    body: ResponseBody,
    onPartialReply?: (text: string) => void,
): Promise<AskResult> {
    const reader = body.getReader();
    const decoder = new TextDecoder();
    const readEvents = createStreamEventReader();
    let partialReply = "";
    for (;;) {
        const { done, value } = await reader.read();
        if (done) return { ok: false, kind: "network" };
        let partialReplyChanged = false;
        for (const event of readEvents(
            decoder.decode(value, { stream: true }),
        )) {
            if (event.type === "done") return answerFrom(event);
            if (event.type === "error") return { ok: false, kind: "server" };
            partialReply =
                event.type === "delta" ? partialReply + event.text : "";
            partialReplyChanged = true;
        }
        if (partialReplyChanged) onPartialReply?.(cleanReply(partialReply));
    }
}

export async function askChat(
    question: string,
    history: ChatTurn[],
    cards: CardState[],
    onPartialReply?: (text: string) => void,
): Promise<AskResult> {
    const controller = new AbortController();
    const timer = setTimeout(
        () => controller.abort(),
        CHAT_REQUEST_TIMEOUT_MILLISECONDS,
    );
    try {
        const { data } = await supabase.auth.getSession();
        const accessToken = data.session?.access_token;
        if (!accessToken) return { ok: false, kind: "server" };

        const response = await fetch(chatFunctionUrl, {
            method: "POST",
            headers: {
                Authorization: `Bearer ${accessToken}`,
                apikey: supabaseKey,
                "Content-Type": "application/json",
            },
            body: JSON.stringify({ question, history, cards, stream: true }),
            signal: controller.signal,
        });
        if (!response.ok) {
            return {
                ok: false,
                kind: response.status === 429 ? "quota" : "server",
            };
        }
        const contentType = response.headers.get("Content-Type") ?? "";
        if (!contentType.includes("text/event-stream") || !response.body) {
            return answerFrom(await response.json());
        }
        return await readStreamedAnswer(response.body, onPartialReply);
    } catch {
        return { ok: false, kind: "network" };
    } finally {
        clearTimeout(timer);
    }
}
