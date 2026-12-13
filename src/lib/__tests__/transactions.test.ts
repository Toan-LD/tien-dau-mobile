import {
    clearDefaultWalletCache,
    createTransaction,
    deleteTransaction,
    listCategoryHistory,
    listTransactionsForDay,
    restoreTransaction,
    subscribeTransactionsChanged,
    validateDraft,
    type TransactionDraft,
} from "@/lib/transactions";
import { makeTransaction } from "@/test-utils/fixtures";
import { fake } from "@/test-utils/supabase-mock";

const draft: TransactionDraft = {
    type: "expense",
    amount: 35000,
    categoryId: "c1",
    date: "2026-11-05",
    note: null,
};

const existing = makeTransaction();

const row = {
    id: "tx-1",
    type: "expense",
    amount: 35000,
    category_id: "c1",
    note: "phở",
    transaction_date: "2026-11-04",
    created_at: "2026-11-04T03:00:00.000Z",
    wallet_id: "w1",
    category: { id: "c1", name: "Ăn uống", icon: "restaurant" },
};

beforeEach(() => clearDefaultWalletCache());

describe("validateDraft", () => {
    it.each([0, 1.5, 1_000_000_000_000])("rejects the amount %p", (amount) => {
        expect(validateDraft({ ...draft, amount })).not.toBeNull();
    });

    it("rejects an empty category", () => {
        expect(validateDraft({ ...draft, categoryId: "" })).not.toBeNull();
    });

    it("accepts a valid draft", () => {
        expect(validateDraft(draft)).toBeNull();
        expect(validateDraft({ ...draft, amount: 999_999_999_999 })).toBeNull();
    });
});

describe("restoreTransaction", () => {
    it("re-inserts every original column plus user_id", async () => {
        await restoreTransaction(existing);
        expect(fake.lastInsert).toMatchObject({
            id: existing.id,
            created_at: existing.createdAt,
            wallet_id: existing.walletId,
            category_id: existing.categoryId,
            note: existing.note,
            transaction_date: existing.date,
            amount: existing.amount,
            type: existing.type,
            user_id: "user-1",
        });
    });

    it("notifies listeners until unsubscribed", async () => {
        const listener = jest.fn();
        const unsubscribe = subscribeTransactionsChanged(listener);
        await restoreTransaction(existing);
        expect(listener).toHaveBeenCalledTimes(1);
        unsubscribe();
        await restoreTransaction(existing);
        expect(listener).toHaveBeenCalledTimes(1);
    });

    it("does not notify on error", async () => {
        const listener = jest.fn();
        const unsubscribe = subscribeTransactionsChanged(listener);
        fake.enqueue("transactions", { error: { message: "boom" } });
        await expect(restoreTransaction(existing)).rejects.toMatchObject({
            message: "boom",
        });
        expect(listener).not.toHaveBeenCalled();
        unsubscribe();
    });
});

describe("createTransaction", () => {
    it("uses the earliest active wallet and sets user_id", async () => {
        fake.enqueue("wallets", { data: { id: "w1" } });
        fake.enqueue("transactions", { data: row });
        expect(await createTransaction(draft)).toEqual(existing);
        expect(fake.lastInsert).toMatchObject({
            user_id: "user-1",
            wallet_id: "w1",
            category_id: "c1",
            amount: 35000,
            transaction_date: "2026-11-05",
            type: "expense",
            note: null,
        });
    });

    it("caches the wallet per user only", async () => {
        fake.enqueue("wallets", { data: { id: "w1" } });
        fake.enqueue("transactions", { data: row });
        fake.enqueue("transactions", { data: row });
        await createTransaction(draft);
        await createTransaction(draft);
        expect(
            fake.callsTo("from").filter(([table]) => table === "wallets"),
        ).toHaveLength(1);

        fake.userId = "user-2";
        fake.enqueue("wallets", { data: { id: "w2" } });
        fake.enqueue("transactions", { data: row });
        await createTransaction(draft);
        expect(fake.lastInsert).toMatchObject({
            user_id: "user-2",
            wallet_id: "w2",
        });
    });

    it("throws when there is no wallet", async () => {
        fake.enqueue("wallets", { data: null });
        await expect(createTransaction(draft)).rejects.toThrow(
            "Không tìm thấy ví",
        );
    });
});

describe("deleteTransaction and queries", () => {
    it("notifies after delete", async () => {
        const listener = jest.fn();
        const unsubscribe = subscribeTransactionsChanged(listener);
        await deleteTransaction("tx-1");
        expect(listener).toHaveBeenCalledTimes(1);
        unsubscribe();
    });

    it("lists a day and maps rows", async () => {
        fake.enqueue("transactions", { data: [row] });
        expect(await listTransactionsForDay("2026-11-04")).toEqual([existing]);
        expect(fake.callsTo("eq")).toContainEqual([
            "transaction_date",
            "2026-11-04",
        ]);
    });
});

describe("listCategoryHistory", () => {
    it("filters by category and type, oldest first", async () => {
        fake.enqueue("transactions", {
            data: [{ transaction_date: "2026-10-02", amount: 5000 }],
        });
        await expect(listCategoryHistory("c1", "expense")).resolves.toEqual([
            { date: "2026-10-02", amount: 5000 },
        ]);
        expect(fake.callsTo("eq")).toEqual([
            ["type", "expense"],
            ["category_id", "c1"],
        ]);
        expect(fake.callsTo("order")).toEqual([["transaction_date"]]);
    });

    it('uses "is null" for transactions without a category', async () => {
        fake.enqueue("transactions", { data: [] });
        await listCategoryHistory(null, "income");
        expect(fake.callsTo("is")).toEqual([["category_id", null]]);
    });
});
