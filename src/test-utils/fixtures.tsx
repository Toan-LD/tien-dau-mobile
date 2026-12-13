import { act, type ReactElement } from "react";
import TestRenderer from "react-test-renderer";

import type { ChatDraft } from "@/lib/chat";
import type { Transaction } from "@/lib/transactions";

export const breakfastDraft: ChatDraft = {
    type: "expense",
    amount: 30000,
    categoryId: "category-food",
    categoryName: "Ăn uống",
    date: "2026-11-06",
    note: "ăn sáng",
    replaces: null,
};

export function makeTransaction(
    overrides: Partial<Transaction> = {},
): Transaction {
    return {
        id: "tx-1",
        type: "expense",
        amount: 35000,
        categoryId: "c1",
        category: { id: "c1", name: "Ăn uống", icon: "restaurant" },
        note: "phở",
        date: "2026-11-04",
        createdAt: "2026-11-04T03:00:00.000Z",
        walletId: "w1",
        ...overrides,
    };
}

export async function renderAsync(element: ReactElement) {
    let renderer!: TestRenderer.ReactTestRenderer;
    await act(async () => {
        renderer = TestRenderer.create(element);
    });
    return renderer;
}
