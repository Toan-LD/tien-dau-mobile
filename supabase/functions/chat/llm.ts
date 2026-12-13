import OpenAI from "openai";
import type {
    ChatCompletionChunk,
    ChatCompletionMessage,
    ChatCompletionMessageParam,
    ChatCompletionTool,
} from "openai/resources/chat/completions";
import type { ChatModel } from "./agent.ts";

export const ATTEMPT_TIMEOUT_MILLISECONDS = 15_000;
const EXTRA_ATTEMPTS = 1;
const MAX_ANSWER_TOKENS = 1000;
const TEMPERATURE = 0.2;

export type OpenAIModelConfig = {
    baseURL: string;
    apiKey: string;
    model: string;
    attemptTimeoutMilliseconds?: number;
    fetch?: typeof globalThis.fetch;
};

type StreamedToolCall = { id: string; name: string; arguments: string };

class StalledStreamError extends Error {}

function hasOutput(delta: ChatCompletionChunk.Choice.Delta): boolean {
    return Boolean(delta.content) || (delta.tool_calls?.length ?? 0) > 0;
}

function addToolCallDeltas(
    toolCalls: StreamedToolCall[],
    deltas: ChatCompletionChunk.Choice.Delta.ToolCall[],
): void {
    for (const delta of deltas) {
        const toolCall = (toolCalls[delta.index] ??= {
            id: "",
            name: "",
            arguments: "",
        });
        if (delta.id) toolCall.id = delta.id;
        if (delta.function?.name) toolCall.name = delta.function.name;
        toolCall.arguments += delta.function?.arguments ?? "";
    }
}

function assembleMessage(
    content: string,
    toolCalls: StreamedToolCall[],
): ChatCompletionMessage {
    const message: ChatCompletionMessage = {
        role: "assistant",
        content: content === "" ? null : content,
        refusal: null,
    };
    const completeToolCalls = toolCalls.filter(Boolean);
    if (completeToolCalls.length > 0) {
        message.tool_calls = completeToolCalls.map((toolCall) => ({
            id: toolCall.id,
            type: "function" as const,
            function: { name: toolCall.name, arguments: toolCall.arguments },
        }));
    }
    return message;
}

export function openAIModel(config: OpenAIModelConfig): ChatModel {
    const attemptTimeoutMilliseconds =
        config.attemptTimeoutMilliseconds ?? ATTEMPT_TIMEOUT_MILLISECONDS;
    const client = new OpenAI({
        baseURL: config.baseURL,
        apiKey: config.apiKey,
        timeout: attemptTimeoutMilliseconds,
        maxRetries: EXTRA_ATTEMPTS,
        fetch: config.fetch,
    });

    function request(
        messages: ChatCompletionMessageParam[],
        tools: ChatCompletionTool[],
    ) {
        return {
            model: config.model,
            messages,
            tools,
            temperature: TEMPERATURE,
            max_tokens: MAX_ANSWER_TOKENS,
        };
    }

    async function streamOnce(
        messages: ChatCompletionMessageParam[],
        tools: ChatCompletionTool[],
        signal: AbortSignal,
        onTextDelta: (text: string) => void,
    ): Promise<ChatCompletionMessage> {
        const stalled = new AbortController();
        const watchdog = setTimeout(
            () => stalled.abort(new StalledStreamError()),
            attemptTimeoutMilliseconds,
        );
        try {
            const stream = await client.chat.completions.create(
                { ...request(messages, tools), stream: true },
                { signal: AbortSignal.any([signal, stalled.signal]) },
            );
            let content = "";
            const toolCalls: StreamedToolCall[] = [];
            for await (const chunk of stream) {
                const delta = chunk.choices[0]?.delta;
                if (!delta || !hasOutput(delta)) continue;
                clearTimeout(watchdog);
                if (delta.content) {
                    content += delta.content;
                    onTextDelta(delta.content);
                }
                addToolCallDeltas(toolCalls, delta.tool_calls ?? []);
            }
            signal.throwIfAborted();
            if (stalled.signal.aborted) throw new StalledStreamError();
            return assembleMessage(content, toolCalls);
        } catch (error) {
            if (stalled.signal.aborted && !signal.aborted) {
                throw new StalledStreamError();
            }
            throw error;
        } finally {
            clearTimeout(watchdog);
        }
    }

    return {
        async complete(messages, tools, signal, onTextDelta) {
            if (!onTextDelta) {
                const completion = await client.chat.completions.create(
                    request(messages, tools),
                    { signal },
                );
                return completion.choices[0].message;
            }
            for (let attempt = 0; ; attempt += 1) {
                try {
                    return await streamOnce(
                        messages,
                        tools,
                        signal,
                        onTextDelta,
                    );
                } catch (error) {
                    const canRetry =
                        error instanceof StalledStreamError &&
                        attempt < EXTRA_ATTEMPTS;
                    if (!canRetry) throw error;
                }
            }
        },
    };
}
