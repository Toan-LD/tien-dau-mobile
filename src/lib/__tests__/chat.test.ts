import { fetch } from "expo/fetch";

import {
    CHAT_REQUEST_TIMEOUT_MILLISECONDS,
    askChat,
    cleanReply,
    parseDrafts,
    type ChatDraft,
} from "@/lib/chat";
import { fake } from "@/test-utils/supabase-mock";

jest.mock("expo/fetch", () => ({ fetch: jest.fn() }));
jest.mock("@/lib/supabase", () => ({
    supabase: jest.requireActual("@/test-utils/supabase-mock").fakeSupabase,
    chatFunctionUrl: "https://project.test/functions/v1/chat",
    supabaseKey: "publishable-key",
}));

const mockedFetch = fetch as unknown as jest.Mock;

beforeEach(() => {
    fake.reset();
    mockedFetch.mockReset();
});

const draft: ChatDraft = {
    type: "expense",
    amount: 30000,
    categoryId: "category-food",
    categoryName: "Ăn uống",
    date: "2026-11-06",
    note: "ăn sáng",
    replaces: null,
};

function streamResponse(chunks: string[]) {
    const encoder = new TextEncoder();
    const remaining = chunks.map((chunk) => encoder.encode(chunk));
    return {
        ok: true,
        status: 200,
        headers: { get: () => "text/event-stream" },
        body: {
            getReader: () => ({
                read: () =>
                    Promise.resolve(
                        remaining.length > 0
                            ? { done: false, value: remaining.shift() }
                            : { done: true, value: undefined },
                    ),
            }),
        },
    };
}

function jsonResponse(status: number, body: unknown) {
    return {
        ok: status >= 200 && status < 300,
        status,
        headers: { get: () => "application/json" },
        json: () => Promise.resolve(body),
    };
}

function event(value: unknown): string {
    return `data: ${JSON.stringify(value)}\n\n`;
}

describe("askChat", () => {
    it("posts the question to the chat function as the signed-in user and asks for a stream", async () => {
        mockedFetch.mockResolvedValueOnce(
            streamResponse([
                event({ type: "done", reply: "Chào bạn", remaining: 49 }),
            ]),
        );
        const history = [
            { role: "user" as const, content: "Chào" },
            { role: "assistant" as const, content: "Chào bạn" },
        ];
        const cards = [{ number: 1, status: "open" as const }];

        await askChat("Tháng này tôi chi bao nhiêu?", history, cards);

        expect(mockedFetch).toHaveBeenCalledTimes(1);
        const [url, options] = mockedFetch.mock.calls[0];
        expect(url).toBe("https://project.test/functions/v1/chat");
        expect(options.method).toBe("POST");
        expect(options.headers).toEqual({
            Authorization: "Bearer access-token",
            apikey: "publishable-key",
            "Content-Type": "application/json",
        });
        expect(JSON.parse(options.body)).toEqual({
            question: "Tháng này tôi chi bao nhiêu?",
            history,
            cards,
            stream: true,
        });
        expect(options.signal).toBeInstanceOf(AbortSignal);
    });

    it("reports the growing reply, then returns the cleaned final answer", async () => {
        mockedFetch.mockResolvedValueOnce(
            streamResponse([
                event({ type: "delta", text: "**Tổng** chi " }),
                event({ type: "delta", text: "là " }) +
                    event({ type: "delta", text: "30.000 đ" }),
                event({
                    type: "done",
                    reply: "**Tổng** chi là 30.000 đ",
                    remaining: 49,
                    drafts: [draft],
                }),
            ]),
        );
        const partialReplies: string[] = [];

        const result = await askChat("Chi bao nhiêu?", [], [], (text) =>
            partialReplies.push(text),
        );

        expect(partialReplies).toEqual(["Tổng chi", "Tổng chi là 30.000 đ"]);
        expect(result).toEqual({
            ok: true,
            reply: "Tổng chi là 30.000 đ",
            remaining: 49,
            drafts: [draft],
        });
    });

    it("clears the partial reply when the server restarts the answer", async () => {
        mockedFetch.mockResolvedValueOnce(
            streamResponse([
                event({ type: "delta", text: "Để mình xem" }),
                event({ type: "restart" }),
                event({ type: "delta", text: "Bạn chi 0 đ." }),
                event({ type: "done", reply: "Bạn chi 0 đ.", remaining: 3 }),
            ]),
        );
        const partialReplies: string[] = [];

        await askChat("Chi bao nhiêu?", [], [], (text) =>
            partialReplies.push(text),
        );

        expect(partialReplies).toEqual(["Để mình xem", "", "Bạn chi 0 đ."]);
    });

    it("joins text that arrives split in the middle of a character", async () => {
        const bytes = new TextEncoder().encode(
            event({ type: "done", reply: "Tiền Đâu", remaining: 1 }),
        );
        const response = streamResponse([]);
        const parts = [bytes.slice(0, 30), bytes.slice(30)];
        response.body.getReader = () => ({
            read: () =>
                Promise.resolve(
                    parts.length > 0
                        ? { done: false, value: parts.shift() }
                        : { done: true, value: undefined },
                ),
        });
        mockedFetch.mockResolvedValueOnce(response);

        expect(await askChat("Chào", [], [])).toMatchObject({
            reply: "Tiền Đâu",
        });
    });

    it("maps a server error event to server", async () => {
        mockedFetch.mockResolvedValueOnce(
            streamResponse([
                event({ type: "delta", text: "Tháng này" }),
                event({ type: "error", error: "timeout" }),
            ]),
        );
        expect(await askChat("câu hỏi", [], [])).toEqual({
            ok: false,
            kind: "server",
        });
    });

    it("maps a stream that ends without an answer to network", async () => {
        mockedFetch.mockResolvedValueOnce(
            streamResponse([event({ type: "delta", text: "Tháng này" })]),
        );
        expect(await askChat("câu hỏi", [], [])).toEqual({
            ok: false,
            kind: "network",
        });
    });

    it("still reads a plain JSON answer from a server without streaming", async () => {
        mockedFetch.mockResolvedValueOnce(
            jsonResponse(200, {
                reply: "**Bấm** Lưu nhé.",
                remaining: 48,
                drafts: [draft],
            }),
        );
        expect(await askChat("ăn sáng 30k", [], [])).toEqual({
            ok: true,
            reply: "Bấm Lưu nhé.",
            remaining: 48,
            drafts: [draft],
        });
    });

    it("treats missing or malformed drafts as empty and drops bad cards", async () => {
        mockedFetch.mockResolvedValueOnce(
            streamResponse([
                event({ type: "done", reply: "Chào", remaining: 48 }),
            ]),
        );
        expect(await askChat("Chào", [], [])).toMatchObject({ drafts: [] });

        mockedFetch.mockResolvedValueOnce(
            streamResponse([
                event({
                    type: "done",
                    reply: "Chào",
                    remaining: 48,
                    drafts: "x",
                }),
            ]),
        );
        expect(await askChat("Chào", [], [])).toMatchObject({ drafts: [] });

        expect(
            parseDrafts([
                draft,
                { ...draft, amount: "30k" },
                { ...draft, amount: 0 },
                { ...draft, amount: 1_000_000_000_000 },
                { ...draft, type: "transfer" },
                { ...draft, date: "06/11/2026" },
                { ...draft, replaces: 0 },
                { ...draft, note: 5 },
                null,
            ]),
        ).toEqual([draft]);
        expect(parseDrafts({ ...draft, replaces: 2 })).toEqual([]);
        expect(parseDrafts([{ ...draft, replaces: 2 }])).toEqual([
            { ...draft, replaces: 2 },
        ]);
    });

    it("gives the request a 40 second timeout, above the server's 30 second cap", () => {
        expect(CHAT_REQUEST_TIMEOUT_MILLISECONDS).toBe(40_000);
    });

    it("aborts the request at the timeout and maps it to network so Thử lại shows", async () => {
        jest.useFakeTimers();
        try {
            mockedFetch.mockImplementationOnce(
                (_url: string, options: { signal: AbortSignal }) =>
                    new Promise((_resolve, reject) => {
                        options.signal.addEventListener("abort", () =>
                            reject(new Error("The operation was aborted")),
                        );
                    }),
            );

            const asked = askChat("câu hỏi", [], []);
            await jest.advanceTimersByTimeAsync(
                CHAT_REQUEST_TIMEOUT_MILLISECONDS,
            );

            expect(await asked).toEqual({ ok: false, kind: "network" });
        } finally {
            jest.useRealTimers();
        }
    });

    it.each([
        [429, "quota"],
        [500, "server"],
        [504, "server"],
        [401, "server"],
    ])("maps HTTP %i to %s", async (status, kind) => {
        mockedFetch.mockResolvedValueOnce(jsonResponse(status, {}));
        expect(await askChat("câu hỏi", [], [])).toEqual({ ok: false, kind });
    });

    it("maps a missing session to server without calling the function", async () => {
        fake.userId = null;
        expect(await askChat("câu hỏi", [], [])).toEqual({
            ok: false,
            kind: "server",
        });
        expect(mockedFetch).not.toHaveBeenCalled();
    });

    it("maps any thrown error to network", async () => {
        mockedFetch.mockRejectedValueOnce(new Error("boom"));
        expect(await askChat("câu hỏi", [], [])).toEqual({
            ok: false,
            kind: "network",
        });
    });
});

describe("cleanReply", () => {
    it("removes bold markers and heading markers", () => {
        expect(cleanReply("## Tiêu đề\n**đậm** và __gạch__")).toBe(
            "Tiêu đề\nđậm và gạch",
        );
    });

    it("turns star bullets into dashes and trims", () => {
        expect(cleanReply("  \n* một\n* hai\n\n")).toBe("- một\n- hai");
    });
});
