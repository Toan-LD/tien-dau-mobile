import { assertEquals, assertRejects } from "@std/assert";
import { openAIModel } from "./llm.ts";

const COMPLETION = {
    id: "completion-1",
    object: "chat.completion",
    created: 0,
    model: "test-model",
    choices: [
        {
            index: 0,
            finish_reason: "stop",
            message: { role: "assistant", content: "Xin chào" },
        },
    ],
};

function completionResponse(): Response {
    return new Response(JSON.stringify(COMPLETION), {
        status: 200,
        headers: { "Content-Type": "application/json" },
    });
}

function stalledUntilAborted(signal: AbortSignal): Promise<Response> {
    return new Promise((_resolve, reject) => {
        if (signal.aborted) reject(signal.reason);
        signal.addEventListener("abort", () => reject(signal.reason));
    });
}

function modelWith(fetch: typeof globalThis.fetch) {
    return openAIModel({
        baseURL: "https://llm.test/v1",
        apiKey: "test-key",
        model: "test-model",
        attemptTimeoutMilliseconds: 50,
        fetch,
    });
}

Deno.test("openAIModel gọi lại khi nhà cung cấp treo một lượt", async () => {
    let attempts = 0;
    const model = modelWith((_input, init) => {
        attempts += 1;
        if (attempts === 1) return stalledUntilAborted(init!.signal!);
        return Promise.resolve(completionResponse());
    });

    const reply = await model.complete(
        [{ role: "user", content: "chào" }],
        [],
        new AbortController().signal,
    );

    assertEquals(reply.content, "Xin chào");
    assertEquals(attempts, 2);
});

Deno.test("openAIModel bỏ cuộc sau một lượt gọi lại", async () => {
    let attempts = 0;
    const model = modelWith((_input, init) => {
        attempts += 1;
        return stalledUntilAborted(init!.signal!);
    });

    await assertRejects(() =>
        model.complete(
            [{ role: "user", content: "chào" }],
            [],
            new AbortController().signal,
        ),
    );
    assertEquals(attempts, 2);
});

Deno.test("openAIModel dừng ngay khi yêu cầu bị huỷ", async () => {
    let attempts = 0;
    const controller = new AbortController();
    const model = modelWith((_input, init) => {
        attempts += 1;
        controller.abort();
        return stalledUntilAborted(init!.signal!);
    });

    await assertRejects(() =>
        model.complete(
            [{ role: "user", content: "chào" }],
            [],
            controller.signal,
        ),
    );
    assertEquals(attempts, 1);
});

function streamResponse(
    chunks: unknown[],
    options: { stallAfter?: number; signal?: AbortSignal } = {},
): Response {
    const encoder = new TextEncoder();
    const body = new ReadableStream<Uint8Array>({
        start(controller) {
            const sent = chunks.slice(0, options.stallAfter ?? chunks.length);
            for (const chunk of sent) {
                controller.enqueue(
                    encoder.encode(`data: ${JSON.stringify(chunk)}\n\n`),
                );
            }
            if (options.stallAfter === undefined) {
                controller.enqueue(encoder.encode("data: [DONE]\n\n"));
                controller.close();
                return;
            }
            options.signal?.addEventListener("abort", () =>
                controller.error(options.signal?.reason),
            );
        },
    });
    return new Response(body, {
        status: 200,
        headers: { "Content-Type": "text/event-stream" },
    });
}

function streamChunk(delta: unknown) {
    return {
        id: "completion-1",
        object: "chat.completion.chunk",
        created: 0,
        model: "test-model",
        choices: [{ index: 0, delta, finish_reason: null }],
    };
}

Deno.test(
    "openAIModel đọc luồng: báo từng đoạn chữ và trả đủ câu trả lời",
    async () => {
        const requestBodies: Record<string, unknown>[] = [];
        const model = modelWith((_input, init) => {
            requestBodies.push(JSON.parse(String(init!.body)));
            return Promise.resolve(
                streamResponse([
                    streamChunk({ role: "assistant", content: "" }),
                    streamChunk({ content: "Xin " }),
                    streamChunk({ content: "chào" }),
                ]),
            );
        });
        const textDeltas: string[] = [];

        const reply = await model.complete(
            [{ role: "user", content: "chào" }],
            [],
            new AbortController().signal,
            (text) => textDeltas.push(text),
        );

        assertEquals(textDeltas, ["Xin ", "chào"]);
        assertEquals(reply.content, "Xin chào");
        assertEquals(reply.tool_calls, undefined);
        assertEquals(requestBodies[0].stream, true);
    },
);

Deno.test(
    "openAIModel đọc luồng: ghép lời gọi công cụ từ nhiều mảnh",
    async () => {
        const model = modelWith(() =>
            Promise.resolve(
                streamResponse([
                    streamChunk({ role: "assistant", content: null }),
                    streamChunk({
                        tool_calls: [
                            {
                                index: 0,
                                id: "call-1",
                                type: "function",
                                function: {
                                    name: "get_summary",
                                    arguments: "",
                                },
                            },
                        ],
                    }),
                    streamChunk({
                        tool_calls: [
                            { index: 0, function: { arguments: '{"period":' } },
                        ],
                    }),
                    streamChunk({
                        tool_calls: [
                            {
                                index: 0,
                                function: { arguments: '"this_month"}' },
                            },
                        ],
                    }),
                ]),
            ),
        );
        const textDeltas: string[] = [];

        const reply = await model.complete(
            [{ role: "user", content: "tháng này chi bao nhiêu" }],
            [],
            new AbortController().signal,
            (text) => textDeltas.push(text),
        );

        assertEquals(textDeltas, []);
        assertEquals(reply.content, null);
        assertEquals(reply.tool_calls, [
            {
                id: "call-1",
                type: "function",
                function: {
                    name: "get_summary",
                    arguments: '{"period":"this_month"}',
                },
            },
        ]);
    },
);

Deno.test(
    "openAIModel đọc luồng: gọi lại khi luồng mở ra rồi đứng im",
    async () => {
        let attempts = 0;
        const model = modelWith((_input, init) => {
            attempts += 1;
            if (attempts === 1) {
                return Promise.resolve(
                    streamResponse(
                        [streamChunk({ role: "assistant", content: "" })],
                        { stallAfter: 1, signal: init!.signal! },
                    ),
                );
            }
            return Promise.resolve(
                streamResponse([streamChunk({ content: "Xin chào" })]),
            );
        });
        const textDeltas: string[] = [];

        const reply = await model.complete(
            [{ role: "user", content: "chào" }],
            [],
            new AbortController().signal,
            (text) => textDeltas.push(text),
        );

        assertEquals(reply.content, "Xin chào");
        assertEquals(textDeltas, ["Xin chào"]);
        assertEquals(attempts, 2);
    },
);

Deno.test(
    "openAIModel đọc luồng: không gọi lại khi đã có chữ rồi mới đứt",
    async () => {
        let attempts = 0;
        const controller = new AbortController();
        const model = modelWith((_input, init) => {
            attempts += 1;
            return Promise.resolve(
                streamResponse([streamChunk({ content: "Xin " })], {
                    stallAfter: 1,
                    signal: init!.signal!,
                }),
            );
        });
        const textDeltas: string[] = [];

        const pending = model.complete(
            [{ role: "user", content: "chào" }],
            [],
            controller.signal,
            (text) => {
                textDeltas.push(text);
                setTimeout(() => controller.abort(new Error("hết giờ")), 120);
            },
        );

        await assertRejects(() => pending);
        assertEquals(textDeltas, ["Xin "]);
        assertEquals(attempts, 1);
    },
);
