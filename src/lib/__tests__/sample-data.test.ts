import type { Category } from "@/lib/categories";
import { toLocalDateString } from "@/lib/dates";
import {
    deleteSampleData,
    generateSampleTransactions,
    insertSampleData,
    SAMPLE_MARKER,
} from "@/lib/sample-data";
import { clearDefaultWalletCache } from "@/lib/transactions";
import { fake } from "@/test-utils/supabase-mock";

function category(name: string, type: "expense" | "income"): Category {
    return { id: `${type}-${name}`, name, icon: null, type, sortOrder: 0 };
}

const categories = [
    ...[
        "Ăn uống",
        "Cà phê",
        "Đi lại",
        "Mua sắm",
        "Hoá đơn",
        "Nhà cửa",
        "Giải trí",
    ].map((name) => category(name, "expense")),
    category("Lương", "income"),
    category("Thưởng", "income"),
];

// 5 Nov 2026, 15:30 local time.
const now = new Date(2026, 10, 5, 15, 30);
const generate = (
    from: string,
    seed: number,
    categoryList: Category[] = categories,
) =>
    generateSampleTransactions({
        from,
        now,
        categories: categoryList,
        seed,
    });
const rows = generate("2026-01-01", 42);

it("fills every month from January to now with a realistic amount of rows", () => {
    expect(rows.length).toBeGreaterThan(600);
    const months = new Set(rows.map((row) => row.transaction_date.slice(0, 7)));
    expect(months.size).toBe(11);
});

it("keeps dates in range and never goes past now", () => {
    for (const row of rows) {
        expect(row.transaction_date >= "2026-01-01").toBe(true);
        expect(row.transaction_date <= "2026-11-05").toBe(true);
        expect(new Date(row.created_at).getTime()).toBeLessThanOrEqual(
            now.getTime(),
        );
    }
});

it("records each row at a time on its own local day", () => {
    for (const row of rows) {
        expect(toLocalDateString(new Date(row.created_at))).toBe(
            row.transaction_date,
        );
    }
});

it("uses whole thousands of đồng, always positive", () => {
    for (const row of rows) {
        expect(Number.isInteger(row.amount)).toBe(true);
        expect(row.amount).toBeGreaterThan(0);
        expect(row.amount % 1000).toBe(0);
    }
});

it("pays the salary on the 10th of every month so far", () => {
    const salary = rows.filter((row) => row.category_id === "income-Lương");
    expect(salary.map((row) => row.transaction_date)).toEqual(
        Array.from(
            { length: 10 },
            (_, index) => `2026-${String(index + 1).padStart(2, "0")}-10`,
        ),
    );
});

it("only uses the categories it was given, with the right type", () => {
    const byId = new Map(categories.map((category) => [category.id, category]));
    for (const row of rows) {
        expect(byId.get(row.category_id)?.type).toBe(row.type);
    }
});

it("is the same for the same seed", () => {
    expect(generate("2026-01-01", 42)).toEqual(rows);
});

it("skips a type that has no categories", () => {
    const onlyExpense = generate(
        "2026-10-01",
        1,
        categories.filter((category) => category.type === "expense"),
    );
    expect(onlyExpense.every((row) => row.type === "expense")).toBe(true);
});

it('puts rows whose category is missing into "Khác", not another category', () => {
    const result = generate("2026-01-01", 42, [
        ...categories,
        category("Khác", "income"),
    ]);
    const salary = result.filter((row) => row.category_id === "income-Lương");
    expect(salary.every((row) => row.transaction_date.endsWith("-10"))).toBe(
        true,
    );
    expect(result.some((row) => row.category_id === "income-Khác")).toBe(true);
});

describe("insertSampleData / deleteSampleData", () => {
    beforeEach(() => clearDefaultWalletCache());

    it("marks every inserted row so it can be removed later", async () => {
        fake.enqueue("wallets", { data: { id: "w1" } });
        fake.enqueue("categories", {
            data: categories.map(({ sortOrder: _sortOrder, ...category }) => ({
                ...category,
                sort_order: 0,
            })),
        });
        const count = await insertSampleData(now);
        expect(count).toBeGreaterThan(600);
        const inserted = fake
            .callsTo("insert")
            .flatMap((args) => args[0] as Record<string, unknown>[]);
        expect(inserted).toHaveLength(count);
        for (const row of inserted) {
            expect(row).toMatchObject({
                user_id: "user-1",
                wallet_id: "w1",
                receipt_url: SAMPLE_MARKER,
            });
        }
    });

    it("deletes only marked rows", async () => {
        await deleteSampleData();
        expect(fake.callsTo("delete")).toHaveLength(1);
        expect(fake.callsTo("eq")).toEqual([["receipt_url", SAMPLE_MARKER]]);
    });
});
