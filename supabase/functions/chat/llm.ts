import OpenAI from "openai";
import type { ChatModel } from "./agent.ts";

export const ATTEMPT_TIMEOUT_MILLISECONDS = 15_000;
const EXTRA_ATTEMPTS = 1;
const MAX_ANSWER_TOKENS = 1000;

export type OpenAIModelConfig = {
    baseURL: string;
    apiKey: string;
    model: string;
    attemptTimeoutMilliseconds?: number;
    fetch?: typeof globalThis.fetch;
};

export function openAIModel(config: OpenAIModelConfig): ChatModel {
    const client = new OpenAI({
        baseURL: config.baseURL,
        apiKey: config.apiKey,
        timeout:
            config.attemptTimeoutMilliseconds ?? ATTEMPT_TIMEOUT_MILLISECONDS,
        maxRetries: EXTRA_ATTEMPTS,
        fetch: config.fetch,
    });
    return {
        async complete(messages, tools, signal) {
            const completion = await client.chat.completions.create(
                {
                    model: config.model,
                    messages,
                    tools,
                    temperature: 0.2,
                    max_tokens: MAX_ANSWER_TOKENS,
                },
                { signal },
            );
            return completion.choices[0].message;
        },
    };
}
