import {
    createContext,
    useContext,
    useReducer,
    useRef,
    type ReactNode,
} from "react";

import { askChat, type ChatTurn } from "@/lib/chat";
import {
    cardsFor,
    chatReducer,
    historyFor,
    historyForRetry,
    initialChatState,
    type ChatMessage,
    type PartialReply,
} from "@/lib/chat-state";
import { createTransaction, validateDraft } from "@/lib/transactions";

export type SaveResult = "saved" | "failed" | "ignored";

type ChatContextValue = {
    messages: ChatMessage[];
    pending: boolean;
    partialReply: PartialReply | undefined;
    send: (text: string) => void;
    retry: (errorId: string) => void;
    reset: () => void;
    saveDraft: (messageId: string) => Promise<SaveResult>;
    dismissDraft: (messageId: string) => void;
};

const ChatContext = createContext<ChatContextValue | null>(null);

export function ChatProvider({ children }: { children: ReactNode }) {
    const [state, dispatch] = useReducer(chatReducer, initialChatState);
    const messageCounter = useRef(0);
    const conversationGeneration = useRef(0);
    const savingMessageIds = useRef(new Set<string>());

    const nextId = () => {
        messageCounter.current += 1;
        return `message-${messageCounter.current}`;
    };

    const ask = async (question: string, history: ChatTurn[]) => {
        const generation = conversationGeneration.current;
        const replyId = nextId();
        const result = await askChat(
            question,
            history,
            cardsFor(state.messages),
            (text) => {
                if (generation !== conversationGeneration.current) return;
                dispatch({ type: "replyProgress", id: replyId, text });
            },
        );
        if (generation !== conversationGeneration.current) return;
        if (result.ok) {
            dispatch({
                type: "reply",
                id: replyId,
                text: result.reply,
                drafts: result.drafts.map((draft) => ({ id: nextId(), draft })),
            });
        } else {
            dispatch({
                type: "fail",
                id: nextId(),
                kind: result.kind,
                question,
            });
        }
    };

    const send = (text: string) => {
        const question = text.trim();
        if (!question || state.pending) return;
        const history = historyFor(state.messages);
        dispatch({ type: "send", id: nextId(), text: question });
        void ask(question, history);
    };

    const retry = (errorId: string) => {
        if (state.pending) return;
        const failed = state.messages.find((message) => message.id === errorId);
        if (failed?.role !== "error") return;
        const history = historyForRetry(state.messages, errorId);
        dispatch({ type: "retry", errorId });
        void ask(failed.question, history);
    };

    const reset = () => {
        conversationGeneration.current += 1;
        dispatch({ type: "reset" });
    };

    const saveDraft = async (messageId: string): Promise<SaveResult> => {
        const message = state.messages.find(
            (candidate) => candidate.id === messageId,
        );
        if (message?.role !== "draft" || message.status !== "open") {
            return "ignored";
        }
        if (savingMessageIds.current.has(messageId)) return "ignored";
        const { type, amount, categoryId, date, note } = message.draft;
        const draft = { type, amount, categoryId, date, note };
        if (validateDraft(draft) !== null) return "failed";

        const generation = conversationGeneration.current;
        const stillCurrent = () =>
            generation === conversationGeneration.current;
        savingMessageIds.current.add(messageId);
        dispatch({ type: "saveStart", id: messageId });
        try {
            const transaction = await createTransaction(draft);
            if (stillCurrent()) {
                dispatch({
                    type: "saveDone",
                    id: messageId,
                    transactionId: transaction.id,
                });
            }
            return "saved";
        } catch {
            if (stillCurrent()) dispatch({ type: "saveFail", id: messageId });
            return "failed";
        } finally {
            savingMessageIds.current.delete(messageId);
        }
    };

    const dismissDraft = (messageId: string) => {
        dispatch({ type: "dismiss", id: messageId });
    };

    return (
        <ChatContext.Provider
            value={{
                messages: state.messages,
                pending: state.pending,
                partialReply: state.partialReply,
                send,
                retry,
                reset,
                saveDraft,
                dismissDraft,
            }}
        >
            {children}
        </ChatContext.Provider>
    );
}

export function useChat(): ChatContextValue {
    const context = useContext(ChatContext);
    if (!context) throw new Error("useChat must be used inside ChatProvider");
    return context;
}
