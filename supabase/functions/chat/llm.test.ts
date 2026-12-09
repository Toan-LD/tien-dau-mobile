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
