export type ChatStreamEvent =
    | { type: "delta"; text: string }
    | { type: "restart" }
    | { type: "done"; reply: string; remaining: number; drafts: unknown }
    | { type: "error" };

const EVENT_SEPARATOR = "\n\n";
const DATA_PREFIX = "data: ";

function parseEvent(block: string): ChatStreamEvent | null {
    if (!block.startsWith(DATA_PREFIX)) return null;
    let value: unknown;
    try {
        value = JSON.parse(block.slice(DATA_PREFIX.length));
    } catch {
        return null;
    }
    if (typeof value !== "object" || value === null) return null;
    const record = value as Record<string, unknown>;
    if (record.type === "delta" && typeof record.text === "string") {
        return { type: "delta", text: record.text };
    }
    if (record.type === "restart") return { type: "restart" };
    if (record.type === "error") return { type: "error" };
    if (
        record.type === "done" &&
        typeof record.reply === "string" &&
        typeof record.remaining === "number"
    ) {
        return {
            type: "done",
            reply: record.reply,
            remaining: record.remaining,
            drafts: record.drafts,
        };
    }
    return null;
}

export function createStreamEventReader(): (text: string) => ChatStreamEvent[] {
    let unfinished = "";
    return (text) => {
        const blocks = (unfinished + text).split(EVENT_SEPARATOR);
        unfinished = blocks.pop() ?? "";
        return blocks
            .map(parseEvent)
            .filter((event): event is ChatStreamEvent => event !== null);
    };
}
