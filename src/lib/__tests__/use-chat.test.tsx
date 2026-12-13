import { act } from "react";
import TestRenderer from "react-test-renderer";

import { askChat, type AskResult, type ChatDraft } from "@/lib/chat";
import { createTransaction, type Transaction } from "@/lib/transactions";
import { ChatProvider, useChat, type SaveResult } from "@/lib/use-chat";
import { breakfastDraft, makeTransaction } from "@/test-utils/fixtures";

jest.mock("@/lib/chat", () => ({ askChat: jest.fn() }));
jest.mock("@/lib/transactions", () => ({
    createTransaction: jest.fn(),
    validateDraft: jest.requireActual("@/lib/transactions").validateDraft,
}));

const mockedAskChat = askChat as jest.MockedFunction<typeof askChat>;
const mockedCreateTransaction = createTransaction as jest.MockedFunction<
    typeof createTransaction
>;

const savedTransaction = makeTransaction({ id: "transaction-1" });

function deferred<Value>() {
    let resolve!: (value: Value) => void;
    const promise = new Promise<Value>((resolver) => {
        resolve = resolver;
    });
    const settle = (value: Value) =>
        act(async () => {
            resolve(value);
            await promise;
        });
    return { promise, settle };
}

function answer(reply: string, drafts: ChatDraft[] = []): AskResult {
    return { ok: true, reply, remaining: 1, drafts };
}

type ChatApi = ReturnType<typeof useChat>;

let unmountChat = () => {};

function renderChat() {
    const current: { api: ChatApi | null } = { api: null };
    function Probe() {
        current.api = useChat();
        return null;
    }
    let renderer!: TestRenderer.ReactTestRenderer;
    act(() => {
        renderer = TestRenderer.create(
            <ChatProvider>
                <Probe />
            </ChatProvider>,
        );
    });
    unmountChat = () => act(() => renderer.unmount());
    return {
        get api() {
            return current.api as ChatApi;
        },
    };
}

async function renderWithDraft() {
    mockedAskChat.mockResolvedValueOnce(
        answer("Bấm Lưu nhé.", [breakfastDraft]),
    );
    const chat = renderChat();
    await act(async () => chat.api.send("ăn sáng 30k"));
    const draftMessage = chat.api.messages[2];
    if (draftMessage.role !== "draft") throw new Error("no draft card");
    return { chat, draftId: draftMessage.id };
}

function draftStatus(chat: ReturnType<typeof renderChat>, id: string) {
    const message = chat.api.messages.find((candidate) => candidate.id === id);
    return message?.role === "draft" ? message.status : null;
}

beforeEach(() => {
    mockedAskChat.mockReset();
    mockedCreateTransaction.mockReset();
});

afterEach(() => unmountChat());

it("shows the reply as it streams and reuses its id for the final message", async () => {
    const pendingAnswer = deferred<AskResult>();
    let reportPartialReply!: (text: string) => void;
    mockedAskChat.mockImplementationOnce(
        (_question, _history, _cards, onPartialReply) => {
            reportPartialReply = onPartialReply!;
            return pendingAnswer.promise;
        },
    );
    const chat = renderChat();

    act(() => chat.api.send("Tháng này tôi chi bao nhiêu?"));
    expect(chat.api.partialReply).toBeUndefined();
    act(() => reportPartialReply("Tháng này"));
    expect(chat.api.partialReply?.text).toBe("Tháng này");
    const partialReplyId = chat.api.partialReply?.id;

    await pendingAnswer.settle(answer("Tháng này bạn chi 0 đ."));

    expect(chat.api.partialReply).toBeUndefined();
    expect(chat.api.messages[1]).toEqual({
        id: partialReplyId,
        role: "assistant",
        text: "Tháng này bạn chi 0 đ.",
    });
});

it("ignores streamed text that arrives after reset", () => {
    let reportPartialReply!: (text: string) => void;
    mockedAskChat.mockImplementationOnce(
        (_question, _history, _cards, onPartialReply) => {
            reportPartialReply = onPartialReply!;
            return new Promise(() => {});
        },
    );
    mockedAskChat.mockReturnValueOnce(new Promise(() => {}));
    const chat = renderChat();

    act(() => chat.api.send("Chào"));
    act(() => chat.api.reset());
    act(() => chat.api.send("Câu mới"));
    act(() => reportPartialReply("Muộn"));

    expect(chat.api.partialReply).toBeUndefined();
});

it("drops the answer of a request that was in flight when reset ran", async () => {
    const pendingAnswer = deferred<AskResult>();
    mockedAskChat.mockReturnValueOnce(pendingAnswer.promise);
    const chat = renderChat();

    act(() => chat.api.send("Chào"));
    expect(chat.api.pending).toBe(true);
    act(() => chat.api.reset());
    await pendingAnswer.settle(answer("Muộn"));

    expect(chat.api.messages).toEqual([]);
    expect(chat.api.pending).toBe(false);
});

it("retries an earlier error by moving it to the end with the right history", async () => {
    mockedAskChat
        .mockResolvedValueOnce({ ok: false, kind: "server" })
        .mockResolvedValueOnce({ ok: false, kind: "server" })
        .mockResolvedValueOnce(answer("Trả lời một"));
    const chat = renderChat();

    await act(async () => chat.api.send("một"));
    await act(async () => chat.api.send("hai"));
    const firstErrorId = chat.api.messages[1].id;
    expect(chat.api.messages.map((message) => message.role)).toEqual([
        "user",
        "error",
        "user",
        "error",
    ]);

    await act(async () => chat.api.retry(firstErrorId));

    expect(mockedAskChat).toHaveBeenLastCalledWith(
        "một",
        [],
        [],
        expect.any(Function),
    );
    expect(
        chat.api.messages.map((message) =>
            message.role === "error"
                ? `error:${message.question}`
                : "text" in message
                  ? message.text
                  : message.role,
        ),
    ).toEqual(["hai", "error:hai", "một", "Trả lời một"]);
    expect(chat.api.pending).toBe(false);
});

it("saveDraft creates the transaction once and marks the card saved", async () => {
    const pendingSave = deferred<Transaction>();
    mockedCreateTransaction.mockReturnValueOnce(pendingSave.promise);
    const { chat, draftId } = await renderWithDraft();

    let first!: Promise<SaveResult>;
    let second!: Promise<SaveResult>;
    act(() => {
        first = chat.api.saveDraft(draftId);
        second = chat.api.saveDraft(draftId);
    });
    expect(draftStatus(chat, draftId)).toBe("saving");
    await pendingSave.settle(savedTransaction);

    expect(await first).toBe("saved");
    expect(await second).toBe("ignored");
    expect(mockedCreateTransaction).toHaveBeenCalledTimes(1);
    expect(mockedCreateTransaction).toHaveBeenCalledWith({
        type: "expense",
        amount: 30000,
        categoryId: "category-food",
        date: "2026-11-06",
        note: "ăn sáng",
    });
    expect(chat.api.messages[2]).toMatchObject({
        status: "saved",
        transactionId: "transaction-1",
    });
});

it("saveDraft failure reports failed and reopens the card", async () => {
    mockedCreateTransaction.mockRejectedValueOnce(new Error("offline"));
    const { chat, draftId } = await renderWithDraft();

    let result!: Promise<SaveResult>;
    await act(async () => {
        result = chat.api.saveDraft(draftId);
        await result;
    });

    expect(await result).toBe("failed");
    expect(draftStatus(chat, draftId)).toBe("open");
});

it("saveDraft that finishes after reset reports saved and does not touch the new conversation", async () => {
    const pendingSave = deferred<Transaction>();
    mockedCreateTransaction.mockReturnValueOnce(pendingSave.promise);
    const { chat, draftId } = await renderWithDraft();

    let result!: Promise<SaveResult>;
    act(() => {
        result = chat.api.saveDraft(draftId);
    });
    act(() => chat.api.reset());
    await pendingSave.settle(savedTransaction);

    expect(await result).toBe("saved");
    expect(chat.api.messages).toEqual([]);
});

it("dismissDraft marks an open card dismissed", async () => {
    const { chat, draftId } = await renderWithDraft();

    act(() => chat.api.dismissDraft(draftId));

    expect(draftStatus(chat, draftId)).toBe("dismissed");
    expect(mockedCreateTransaction).not.toHaveBeenCalled();
});

it("send passes the current card states", async () => {
    const { chat, draftId } = await renderWithDraft();
    act(() => chat.api.dismissDraft(draftId));
    mockedAskChat.mockResolvedValueOnce(answer("Ừ"));

    await act(async () => chat.api.send("thôi"));

    expect(mockedAskChat).toHaveBeenLastCalledWith(
        "thôi",
        [
            { role: "user", content: "ăn sáng 30k" },
            {
                role: "assistant",
                content:
                    "Bấm Lưu nhé.\n[Thẻ 1: Chi 30.000 đ · Ăn uống · 2026-11-06 · ăn sáng · đã bỏ]",
            },
        ],
        [{ number: 1, status: "dismissed" }],
        expect.any(Function),
    );
});
