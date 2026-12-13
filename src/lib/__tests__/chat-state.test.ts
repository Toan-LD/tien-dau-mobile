import type { ChatDraft } from "@/lib/chat";
import {
    cardsFor,
    chatReducer,
    describeDraft,
    ERROR_TEXT,
    historyFor,
    historyForRetry,
    initialChatState,
    INTRO_TEXT,
    SUGGESTIONS,
    type ChatMessage,
    type ChatState,
    type DraftMessage,
} from "@/lib/chat-state";
import { breakfastDraft as breakfast } from "@/test-utils/fixtures";

const question: ChatMessage = { id: "m1", role: "user", text: "Chào" };
const answer: ChatMessage = { id: "m2", role: "assistant", text: "Chào bạn" };
const partialReply = { id: "m2", text: "Tháng này" };

function draftMessage(
    id: string,
    number: number,
    status: DraftMessage["status"] = "open",
    draft: ChatDraft = breakfast,
): DraftMessage {
    return {
        id,
        role: "draft",
        number,
        draft,
        status,
        transactionId: status === "saved" ? `transaction-${number}` : null,
        previousAlreadySaved: false,
    };
}

function stateOf(messages: ChatMessage[], pending = false): ChatState {
    return { messages, pending };
}

function reply(
    state: ChatState,
    id: string,
    drafts: { id: string; draft: ChatDraft }[],
): ChatState {
    return chatReducer(state, {
        type: "reply",
        id,
        text: "Bấm Lưu nhé.",
        drafts,
    });
}

describe("chatReducer", () => {
    it("send appends the user message and sets pending", () => {
        expect(
            chatReducer(initialChatState, {
                type: "send",
                id: "m1",
                text: "Chào",
            }),
        ).toEqual(stateOf([question], true));
    });

    it("send while pending keeps the state", () => {
        const pendingState = stateOf([question], true);
        expect(
            chatReducer(pendingState, { type: "send", id: "m3", text: "Thêm" }),
        ).toBe(pendingState);
    });

    it("reply appends the assistant message and clears pending", () => {
        expect(
            chatReducer(stateOf([question], true), {
                type: "reply",
                id: "m2",
                text: "Chào bạn",
                drafts: [],
            }),
        ).toEqual(stateOf([question, answer]));
    });

    it("reply with drafts appends numbered draft messages after the answer", () => {
        const first = reply(stateOf([question], true), "a1", [
            { id: "d1", draft: breakfast },
            { id: "d2", draft: { ...breakfast, note: "cafe" } },
        ]);
        const second = reply(
            chatReducer(first, { type: "send", id: "u2", text: "thêm" }),
            "a2",
            [{ id: "d3", draft: breakfast }],
        );
        expect(second.messages.map((message) => message.role)).toEqual([
            "user",
            "assistant",
            "draft",
            "draft",
            "user",
            "assistant",
            "draft",
        ]);
        expect(second.messages[2]).toEqual(draftMessage("d1", 1));
        expect(second.messages[3]).toEqual(
            draftMessage("d2", 2, "open", { ...breakfast, note: "cafe" }),
        );
        expect(second.messages[6]).toEqual(draftMessage("d3", 3));
        expect(second.pending).toBe(false);
    });

    it("save flow: open → saving → saved, and saveFail returns to open", () => {
        const saving = chatReducer(stateOf([draftMessage("d1", 1)]), {
            type: "saveStart",
            id: "d1",
        });
        expect(saving.messages[0]).toMatchObject({ status: "saving" });
        expect(
            chatReducer(saving, {
                type: "saveDone",
                id: "d1",
                transactionId: "transaction-1",
            }).messages[0],
        ).toMatchObject({ status: "saved", transactionId: "transaction-1" });
        expect(
            chatReducer(saving, { type: "saveFail", id: "d1" }).messages[0],
        ).toMatchObject({ status: "open", transactionId: null });
    });

    it.each(["saving", "saved", "dismissed", "replaced"] as const)(
        "saveStart is ignored when the card is %s",
        (status) => {
            const state = stateOf([draftMessage("d1", 1, status)]);
            expect(chatReducer(state, { type: "saveStart", id: "d1" })).toBe(
                state,
            );
        },
    );

    it("dismiss marks an open card dismissed and leaves other states alone", () => {
        expect(
            chatReducer(stateOf([draftMessage("d1", 1)]), {
                type: "dismiss",
                id: "d1",
            }).messages[0],
        ).toMatchObject({ status: "dismissed" });
        const saved = stateOf([draftMessage("d1", 1, "saved")]);
        expect(chatReducer(saved, { type: "dismiss", id: "d1" })).toBe(saved);
    });

    it("a draft with replaces closes the open card it replaces", () => {
        const state = reply(
            stateOf([answer, draftMessage("d1", 1)], true),
            "a2",
            [{ id: "d2", draft: { ...breakfast, amount: 35000, replaces: 1 } }],
        );
        expect(state.messages[1]).toMatchObject({ status: "replaced" });
        expect(state.messages[3]).toMatchObject({
            number: 2,
            status: "open",
            previousAlreadySaved: false,
        });
    });

    it.each(["saving", "saved"] as const)(
        "a draft replacing a card that is %s leaves it alone and warns",
        (status) => {
            const state = reply(
                stateOf([draftMessage("d1", 1, status)], true),
                "a2",
                [{ id: "d2", draft: { ...breakfast, replaces: 1 } }],
            );
            expect(state.messages[0]).toMatchObject({ status });
            expect(state.messages[2]).toMatchObject({
                status: "open",
                previousAlreadySaved: true,
            });
        },
    );

    it("a draft replacing a dismissed or unknown card changes nothing else", () => {
        const state = reply(
            stateOf([draftMessage("d1", 1, "dismissed")], true),
            "a2",
            [
                { id: "d2", draft: { ...breakfast, replaces: 1 } },
                { id: "d3", draft: { ...breakfast, replaces: 9 } },
            ],
        );
        expect(state.messages[0]).toMatchObject({ status: "dismissed" });
        expect(state.messages[2]).toMatchObject({
            previousAlreadySaved: false,
        });
        expect(state.messages[3]).toMatchObject({
            previousAlreadySaved: false,
        });
    });

    it("actions for unknown ids after reset are ignored", () => {
        const state = chatReducer(stateOf([draftMessage("d1", 1, "saving")]), {
            type: "reset",
        });
        expect(
            chatReducer(state, {
                type: "saveDone",
                id: "d1",
                transactionId: "transaction-1",
            }),
        ).toEqual(initialChatState);
        expect(chatReducer(state, { type: "saveFail", id: "d1" })).toEqual(
            initialChatState,
        );
    });

    it("replyProgress keeps the growing reply beside the messages while pending", () => {
        const state = chatReducer(stateOf([question], true), {
            type: "replyProgress",
            ...partialReply,
        });
        expect(state).toEqual({ ...stateOf([question], true), partialReply });
        expect(
            chatReducer(state, {
                type: "replyProgress",
                id: "m2",
                text: "Tháng này bạn chi",
            }).partialReply,
        ).toEqual({ id: "m2", text: "Tháng này bạn chi" });
    });

    it("replyProgress with empty text removes the partial reply", () => {
        const state = chatReducer(
            { ...stateOf([question], true), partialReply },
            { type: "replyProgress", id: "m2", text: "" },
        );
        expect(state.partialReply).toBeUndefined();
        expect(state.pending).toBe(true);
    });

    it("replyProgress is ignored when no question is pending", () => {
        const state = stateOf([question]);
        expect(
            chatReducer(state, {
                type: "replyProgress",
                id: "m2",
                text: "Muộn",
            }),
        ).toBe(state);
    });

    it("reply, fail and reset drop the partial reply", () => {
        const streaming = { ...stateOf([question], true), partialReply };
        const actions: Parameters<typeof chatReducer>[1][] = [
            {
                type: "reply",
                id: "m2",
                text: "Tháng này bạn chi 0 đ.",
                drafts: [],
            },
            { type: "fail", id: "m3", kind: "server", question: "Chào" },
            { type: "reset" },
        ];
        for (const action of actions) {
            expect(chatReducer(streaming, action).partialReply).toBeUndefined();
        }
    });

    it("saving a card while a reply streams keeps the partial reply", () => {
        const state = chatReducer(
            { ...stateOf([draftMessage("d1", 1)], true), partialReply },
            { type: "saveStart", id: "d1" },
        );
        expect(state.partialReply).toEqual(partialReply);
    });

    it("fail appends an error message carrying the question", () => {
        expect(
            chatReducer(stateOf([question], true), {
                type: "fail",
                id: "m2",
                kind: "network",
                question: "Chào",
            }),
        ).toEqual(
            stateOf([
                question,
                { id: "m2", role: "error", kind: "network", question: "Chào" },
            ]),
        );
    });

    it("retry moves the failed question to the end and sets pending", () => {
        const failedQuestion: ChatMessage = {
            id: "m3",
            role: "user",
            text: "Hỏi lại",
        };
        const state = chatReducer(
            stateOf([
                question,
                answer,
                failedQuestion,
                {
                    id: "m4",
                    role: "error",
                    kind: "server",
                    question: "Hỏi lại",
                },
            ]),
            { type: "retry", errorId: "m4" },
        );
        expect(state).toEqual(
            stateOf([question, answer, failedQuestion], true),
        );
    });

    it("retrying an earlier error keeps later turns before it", () => {
        const messages: ChatMessage[] = [
            { id: "u1", role: "user", text: "một" },
            { id: "e1", role: "error", kind: "network", question: "một" },
            { id: "u2", role: "user", text: "hai" },
            { id: "e2", role: "error", kind: "network", question: "hai" },
        ];
        expect(
            chatReducer(stateOf(messages), { type: "retry", errorId: "e1" }),
        ).toEqual(stateOf([messages[2], messages[3], messages[0]], true));
    });

    it("retry with an unknown id keeps the state", () => {
        const state = stateOf([question]);
        expect(chatReducer(state, { type: "retry", errorId: "nope" })).toBe(
            state,
        );
    });

    it("reset returns the initial state", () => {
        expect(
            chatReducer(stateOf([question, answer], true), { type: "reset" }),
        ).toEqual(initialChatState);
    });
});

describe("historyFor", () => {
    it("drops error messages and unanswered user messages", () => {
        expect(
            historyFor([
                question,
                { id: "m2", role: "error", kind: "server", question: "Chào" },
                { id: "m3", role: "user", text: "Hỏi lại" },
                { id: "m4", role: "assistant", text: "Trả lời" },
                { id: "m5", role: "user", text: "Chưa có trả lời" },
            ]),
        ).toEqual([
            { role: "user", content: "Hỏi lại" },
            { role: "assistant", content: "Trả lời" },
        ]);
    });

    it("appends one [Thẻ N: ...] line per card with its status", () => {
        expect(
            historyFor([
                question,
                answer,
                draftMessage("d1", 1, "saved"),
                draftMessage("d2", 2, "open"),
                draftMessage("d3", 3, "saving"),
                draftMessage("d4", 4, "dismissed"),
                draftMessage("d5", 5, "replaced"),
                { id: "u2", role: "user", text: "thêm cafe" },
                { id: "a2", role: "assistant", text: "Bấm Lưu nhé." },
                draftMessage("d6", 6, "open", { ...breakfast, note: null }),
            ]),
        ).toEqual([
            { role: "user", content: "Chào" },
            {
                role: "assistant",
                content:
                    "Chào bạn" +
                    "\n[Thẻ 1: Chi 30.000 đ · Ăn uống · 2026-11-06 · ăn sáng · đã lưu]" +
                    "\n[Thẻ 2: Chi 30.000 đ · Ăn uống · 2026-11-06 · ăn sáng · còn chờ]" +
                    "\n[Thẻ 3: Chi 30.000 đ · Ăn uống · 2026-11-06 · ăn sáng · còn chờ]" +
                    "\n[Thẻ 4: Chi 30.000 đ · Ăn uống · 2026-11-06 · ăn sáng · đã bỏ]" +
                    "\n[Thẻ 5: Chi 30.000 đ · Ăn uống · 2026-11-06 · ăn sáng · đã thay]",
            },
            { role: "user", content: "thêm cafe" },
            {
                role: "assistant",
                content:
                    "Bấm Lưu nhé.\n[Thẻ 6: Chi 30.000 đ · Ăn uống · 2026-11-06 · còn chờ]",
            },
        ]);
    });

    it("keeps only the last 10 turns in order", () => {
        const messages = Array.from({ length: 7 }, (_, index) => [
            { id: `u${index + 1}`, role: "user", text: `q${index + 1}` },
            { id: `a${index + 1}`, role: "assistant", text: `a${index + 1}` },
        ]).flat() as ChatMessage[];
        const history = historyFor(messages);
        expect(history).toHaveLength(10);
        expect(history[0]).toEqual({ role: "user", content: "q3" });
        expect(history[9]).toEqual({ role: "assistant", content: "a7" });
    });
});

describe("historyForRetry", () => {
    it("keeps answered turns that come after the failed question", () => {
        expect(
            historyForRetry(
                [
                    { id: "u1", role: "user", text: "một" },
                    {
                        id: "e1",
                        role: "error",
                        kind: "server",
                        question: "một",
                    },
                    { id: "u2", role: "user", text: "hai" },
                    { id: "a2", role: "assistant", text: "trả lời hai" },
                ],
                "e1",
            ),
        ).toEqual([
            { role: "user", content: "hai" },
            { role: "assistant", content: "trả lời hai" },
        ]);
    });
});

describe("describeDraft", () => {
    it("joins kind, amount, category, date and note", () => {
        expect(describeDraft(breakfast)).toBe(
            "Chi 30.000 đ · Ăn uống · 2026-11-06 · ăn sáng",
        );
        expect(
            describeDraft({
                ...breakfast,
                type: "income",
                amount: 15_000_000,
                categoryName: "Lương",
                note: null,
            }),
        ).toBe("Thu 15.000.000 đ · Lương · 2026-11-06");
    });
});

describe("cardsFor", () => {
    it("maps saving to open and keeps the last 20", () => {
        const cards = cardsFor([
            question,
            answer,
            ...Array.from({ length: 22 }, (_, index) => {
                const number = index + 1;
                const status =
                    number === 22 ? "saving" : number === 21 ? "saved" : "open";
                return draftMessage(`d${number}`, number, status);
            }),
        ]);
        expect(cards).toHaveLength(20);
        expect(cards[0]).toEqual({ number: 3, status: "open" });
        expect(cards[18]).toEqual({ number: 21, status: "saved" });
        expect(cards[19]).toEqual({ number: 22, status: "open" });
    });
});

describe("screen copy", () => {
    it("mentions recording and suggests a recording sentence", () => {
        expect(INTRO_TEXT).toBe(
            "Hỏi về thu chi, ghi nhanh một khoản, hoặc hỏi cách dùng Tiền Đâu.",
        );
        expect(SUGGESTIONS).toHaveLength(4);
        expect(SUGGESTIONS).toContain("Hôm nay ăn sáng 30k");
        expect(SUGGESTIONS).not.toContain("Hôm qua tôi tiêu những gì?");
    });

    it("uses the fixed Vietnamese error sentences", () => {
        expect(ERROR_TEXT).toMatchObject({
            quota: "Hôm nay bạn đã hỏi đủ 50 câu. Mai hỏi tiếp nhé.",
            network: "Không kết nối được. Kiểm tra mạng rồi thử lại.",
            server: "Có lỗi xảy ra, bạn thử lại sau.",
        });
    });
});
