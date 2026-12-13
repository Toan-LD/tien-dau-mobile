import type {
    ChatCompletionMessage,
    ChatCompletionMessageParam,
} from "openai/resources/chat/completions";
import type { ChatModel } from "./agent.ts";

export function textReply(content: string | null): ChatCompletionMessage {
    return { role: "assistant", content, refusal: null };
}

export function toolCallsReply(
    calls: [name: string, argumentsObject: unknown, id?: string][],
): ChatCompletionMessage {
    return {
        role: "assistant",
        content: null,
        refusal: null,
        tool_calls: calls.map(([name, argumentsObject, id]) => ({
            id: id ?? `call-${name}`,
            type: "function" as const,
            function: { name, arguments: JSON.stringify(argumentsObject) },
        })),
    };
}

export function toolCallReply(name: string, argumentsObject: unknown) {
    return toolCallsReply([[name, argumentsObject]]);
}

export function recordingModel(replies: ChatCompletionMessage[]) {
    const receivedMessages: ChatCompletionMessageParam[][] = [];
    const model: ChatModel = {
        complete(messages) {
            receivedMessages.push(structuredClone(messages));
            return Promise.resolve(replies[receivedMessages.length - 1]);
        },
    };
    return { model, receivedMessages };
}

export function streamingModel(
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
