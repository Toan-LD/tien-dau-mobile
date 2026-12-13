import { assertEquals, assertRejects } from "@std/assert";
import type {
    ChatCompletionMessage,
    ChatCompletionMessageParam,
    ChatCompletionTool,
} from "openai/resources/chat/completions";
import { GIVE_UP_REPLY, runAgent } from "./agent.ts";
import type { ChatModel } from "./agent.ts";
import type { ToolResult } from "./tools.ts";

function textReply(content: string | null): ChatCompletionMessage {
    return { role: "assistant", content, refusal: null };
}

function toolReply(...toolCallIds: string[]): ChatCompletionMessage {
    return {
        role: "assistant",
        content: null,
        refusal: null,
        tool_calls: toolCallIds.map((id) => ({
            id,
            type: "function" as const,
            function: { name: `tool_${id}`, arguments: `{"id":"${id}"}` },
        })),
    };
}

function scriptedModel(replies: ChatCompletionMessage[]) {
    const receivedMessages: ChatCompletionMessageParam[][] = [];
    const receivedTools: ChatCompletionTool[][] = [];
    const model: ChatModel = {
        complete(messages, tools) {
            receivedMessages.push(structuredClone(messages));
            receivedTools.push(tools);
            const reply = replies[receivedMessages.length - 1];
            return Promise.resolve(reply);
        },
    };
    return { model, receivedMessages, receivedTools };
}

function baseOptions(model: ChatModel, toolCalls: string[][] = []) {
    return {
        model,
        system: "SYSTEM",
        history: [
            { role: "user" as const, content: "câu trước" },
            { role: "assistant" as const, content: "trả lời trước" },
        ],
        question: "câu hỏi mới",
        runTool(name: string, argumentsJson: string) {
            toolCalls.push([name, argumentsJson]);
            return Promise.resolve(`kết quả ${name}`);
        },
        signal: new AbortController().signal,
    };
}

Deno.test(
    "không gọi tool: trả content đã trim, gửi [system, ...history, user]",
    async () => {
        const { model, receivedMessages } = scriptedModel([
            textReply("  Xin chào  \n"),
        ]);
        const answer = await runAgent(baseOptions(model));
        assertEquals(answer, "Xin chào");
        assertEquals(receivedMessages, [
            [
                { role: "system", content: "SYSTEM" },
                { role: "user", content: "câu trước" },
                { role: "assistant", content: "trả lời trước" },
                { role: "user", content: "câu hỏi mới" },
            ],
        ]);
    },
);

Deno.test(
    "một vòng tool: chạy tuần tự và gửi lại kết quả với đúng tool_call_id",
    async () => {
        const toolCalls: string[][] = [];
        const firstReply = toolReply("a", "b");
        const { model, receivedMessages } = scriptedModel([
            firstReply,
            textReply("Xong"),
        ]);
        const answer = await runAgent(baseOptions(model, toolCalls));
        assertEquals(answer, "Xong");
        assertEquals(toolCalls, [
            ["tool_a", '{"id":"a"}'],
            ["tool_b", '{"id":"b"}'],
        ]);
        assertEquals(receivedMessages.length, 2);
        assertEquals(receivedMessages[1].slice(4), [
            firstReply,
            { role: "tool", tool_call_id: "a", content: "kết quả tool_a" },
            { role: "tool", tool_call_id: "b", content: "kết quả tool_b" },
        ]);
    },
);

Deno.test(
    "đòi tool cả 6 lần: gọi model 6 lần, chạy 5 vòng, trả GIVE_UP_REPLY",
    async () => {
        const toolCalls: string[][] = [];
        const { model, receivedMessages } = scriptedModel(
            Array.from({ length: 6 }, (_, index) => toolReply(`call${index}`)),
        );
        const answer = await runAgent(baseOptions(model, toolCalls));
        assertEquals(answer, GIVE_UP_REPLY);
        assertEquals(receivedMessages.length, 6);
        assertEquals(toolCalls.length, 5);
    },
);

Deno.test(
    "content rỗng hoặc toàn khoảng trắng: trả GIVE_UP_REPLY",
    async () => {
        for (const content of ["", "   \n ", null]) {
            const { model } = scriptedModel([textReply(content)]);
            assertEquals(await runAgent(baseOptions(model)), GIVE_UP_REPLY);
        }
    },
);

Deno.test(
    "replyAfterTools trả câu: dừng sau vòng tool, không gọi model lần nữa",
    async () => {
        const toolCalls: string[][] = [];
        const { model, receivedMessages } = scriptedModel([
            toolReply("a", "b"),
            textReply("không được dùng"),
        ]);
        const seenResults: ToolResult[][] = [];
        const answer = await runAgent({
            ...baseOptions(model, toolCalls),
            replyAfterTools(results) {
                seenResults.push(results);
                return "Câu do server viết";
            },
        });
        assertEquals(answer, "Câu do server viết");
        assertEquals(receivedMessages.length, 1);
        assertEquals(toolCalls.length, 2);
        assertEquals(seenResults, [
            [
                { name: "tool_a", content: "kết quả tool_a" },
                { name: "tool_b", content: "kết quả tool_b" },
            ],
        ]);
    },
);

Deno.test("replyAfterTools trả null: hỏi model như thường", async () => {
    const { model, receivedMessages } = scriptedModel([
        toolReply("a"),
        textReply("Xong"),
    ]);
    const answer = await runAgent({
        ...baseOptions(model),
        replyAfterTools: () => null,
    });
    assertEquals(answer, "Xong");
    assertEquals(receivedMessages.length, 2);
});

Deno.test("lỗi từ runTool được ném ra, không nuốt", async () => {
    const { model } = scriptedModel([toolReply("a")]);
    const options = {
        ...baseOptions(model),
        runTool: () => Promise.reject(new Error("hỏng")),
    };
    await assertRejects(() => runAgent(options), Error, "hỏng");
});

Deno.test("GIVE_UP_REPLY đúng nguyên văn", () => {
    assertEquals(
        GIVE_UP_REPLY,
        "Mình chưa trả lời được câu này, bạn hỏi cụ thể hơn nhé.",
    );
});

function streamingModel(
    rounds: { textDeltas: string[]; reply: ChatCompletionMessage }[],
) {
    let round = 0;
    const receivedCallbacks: unknown[] = [];
    const model: ChatModel = {
        complete(_messages, _tools, _signal, onTextDelta) {
            receivedCallbacks.push(onTextDelta);
            const current = rounds[round];
            round += 1;
            for (const text of current.textDeltas) onTextDelta?.(text);
            return Promise.resolve(current.reply);
        },
    };
    return { model, receivedCallbacks };
}

Deno.test("chuyển từng đoạn chữ của câu trả lời cho onTextDelta", async () => {
    const { model } = streamingModel([
        { textDeltas: ["Xin ", "chào"], reply: textReply("Xin chào") },
    ]);
    const events: string[] = [];

    const answer = await runAgent({
        ...baseOptions(model),
        onTextDelta: (text) => events.push(`chữ:${text}`),
        onTextDiscarded: () => events.push("bỏ"),
    });

    assertEquals(answer, "Xin chào");
    assertEquals(events, ["chữ:Xin ", "chữ:chào"]);
});

Deno.test(
    "chữ viết ra trước khi gọi công cụ bị bỏ trước khi lượt sau bắt đầu",
    async () => {
        const { model } = streamingModel([
            { textDeltas: ["Để mình xem"], reply: toolReply("a") },
            { textDeltas: [], reply: toolReply("b") },
            { textDeltas: ["Bạn chi 0 đ."], reply: textReply("Bạn chi 0 đ.") },
        ]);
        const events: string[] = [];

        const answer = await runAgent({
            ...baseOptions(model),
            onTextDelta: (text) => events.push(`chữ:${text}`),
            onTextDiscarded: () => events.push("bỏ"),
        });

        assertEquals(answer, "Bạn chi 0 đ.");
        assertEquals(events, ["chữ:Để mình xem", "bỏ", "chữ:Bạn chi 0 đ."]);
    },
);

Deno.test("không có onTextDelta thì gọi model theo kiểu thường", async () => {
    const { model, receivedCallbacks } = streamingModel([
        { textDeltas: [], reply: textReply("Xin chào") },
    ]);

    await runAgent(baseOptions(model));

    assertEquals(receivedCallbacks, [undefined]);
});
