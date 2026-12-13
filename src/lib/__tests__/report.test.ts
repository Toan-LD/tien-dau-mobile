import {
    buildMonthReport,
    formatShare,
    historySummary,
    monthlyTotals,
    movingAverage,
    niceTicks,
    sumByType,
    toDonutSlices,
    type CategoryTotal,
} from "@/lib/report";
import type { Transaction } from "@/lib/transactions";
import { makeTransaction } from "@/test-utils/fixtures";

const food = { id: "c1", name: "Ăn uống", icon: "restaurant" };
const bills = { id: "c2", name: "Hoá đơn", icon: "receipt" };
const salary = { id: "c3", name: "Lương", icon: "cash" };
const bonus = { id: "c4", name: "Thưởng", icon: "gift" };

function transaction(
    type: "expense" | "income",
    amount: number,
    category: Transaction["category"],
) {
    return makeTransaction({
        type,
        amount,
        categoryId: category?.id ?? null,
        category,
    });
}

describe("buildMonthReport", () => {
    it("totals and groups by category, largest first", () => {
        const report = buildMonthReport([
            transaction("expense", 3200000, bills),
            transaction("expense", 2500000, food),
            transaction("expense", 100000, null),
            transaction("income", 13000000, salary),
            transaction("income", 2000000, bonus),
        ]);
        expect(report).toMatchObject({
            income: 15000000,
            expense: 5800000,
            balance: 9200000,
        });
        expect(
            report.expenseByCategory.map((category) => category.name),
        ).toEqual(["Hoá đơn", "Ăn uống", "Không phân loại"]);
        expect(report.incomeByCategory[0]).toMatchObject({
            name: "Lương",
            total: 13000000,
        });
    });

    it("is empty for no transactions", () => {
        expect(buildMonthReport([])).toEqual({
            income: 0,
            expense: 0,
            balance: 0,
            expenseByCategory: [],
            incomeByCategory: [],
        });
    });

    it("merges the same category and sorts the totals largest first", () => {
        expect(
            buildMonthReport([
                transaction("expense", 100, bills),
                transaction("expense", 100, food),
                transaction("expense", 50, food),
                transaction("expense", 150, bills),
            ]).expenseByCategory,
        ).toEqual([
            { categoryId: "c2", name: "Hoá đơn", icon: "receipt", total: 250 },
            {
                categoryId: "c1",
                name: "Ăn uống",
                icon: "restaurant",
                total: 150,
            },
        ]);
    });

    it("breaks ties by name", () => {
        expect(
            buildMonthReport([
                transaction("expense", 100, bills),
                transaction("expense", 100, food),
            ]).expenseByCategory.map((category) => category.name),
        ).toEqual(["Ăn uống", "Hoá đơn"]);
    });

    it("skips transfers", () => {
        const transfer = {
            ...transaction("expense", 999, food),
            type: "transfer",
        } as unknown as Transaction;
        expect(buildMonthReport([transfer]).expense).toBe(0);
    });
});

describe("sumByType", () => {
    it("sums income and expense", () => {
        expect(
            sumByType([
                transaction("expense", 35000, food),
                transaction("income", 5000, salary),
            ]),
        ).toEqual({ income: 5000, expense: 35000 });
    });
});

describe("toDonutSlices", () => {
    const categoryTotal = (name: string, total: number): CategoryTotal => ({
        categoryId: name,
        name,
        icon: null,
        total,
    });

    it("gives each category its share and a colour slot in order", () => {
        expect(
            toDonutSlices([categoryTotal("Ăn", 300), categoryTotal("Xe", 100)]),
        ).toEqual([
            {
                key: "Ăn",
                name: "Ăn",
                icon: null,
                total: 300,
                share: 0.75,
                slot: 0,
            },
            {
                key: "Xe",
                name: "Xe",
                icon: null,
                total: 100,
                share: 0.25,
                slot: 1,
            },
        ]);
    });

    it("keeps five slices and folds the rest into Khác", () => {
        const slices = toDonutSlices(
            [60, 10, 10, 10, 5, 3, 2].map((total, index) =>
                categoryTotal("abcdefg"[index], total),
            ),
        );
        expect(slices.map((slice) => slice.name)).toEqual([
            "a",
            "b",
            "c",
            "d",
            "e",
            "Khác",
        ]);
        expect(slices[5]).toMatchObject({
            key: "other",
            total: 5,
            share: 0.05,
            slot: "other",
        });
    });

    it("keeps a single leftover under its own name, in the grey slot", () => {
        const slices = toDonutSlices(
            ["a", "b", "c", "d", "e", "f"].map((name) =>
                categoryTotal(name, 10),
            ),
        );
        expect(slices).toHaveLength(6);
        expect(slices[5]).toMatchObject({
            key: "f",
            name: "f",
            total: 10,
            slot: "other",
        });
    });

    it("returns nothing when there is nothing to show", () => {
        expect(toDonutSlices([])).toEqual([]);
    });
});

describe("monthlyTotals", () => {
    const now = { year: 2026, month: 11 };

    it("sums each month and fills months with nothing as zero", () => {
        expect(
            monthlyTotals(
                [
                    { date: "2026-08-03", amount: 100 },
                    { date: "2026-08-20", amount: 50 },
                    { date: "2026-10-01", amount: 30 },
                ],
                now,
            ),
        ).toEqual([
            { year: 2026, month: 8, total: 150 },
            { year: 2026, month: 9, total: 0 },
            { year: 2026, month: 10, total: 30 },
            { year: 2026, month: 11, total: 0 },
        ]);
    });

    it("runs across a new year", () => {
        expect(
            monthlyTotals([{ date: "2025-12-31", amount: 10 }], {
                year: 2026,
                month: 1,
            }).map((month) => month.month),
        ).toEqual([12, 1]);
    });

    it("returns nothing when there are no rows", () => {
        expect(monthlyTotals([], now)).toEqual([]);
    });
});

describe("historySummary", () => {
    it("gives the total, the monthly average and the biggest month", () => {
        expect(
            historySummary([
                { year: 2026, month: 9, total: 100 },
                { year: 2026, month: 10, total: 0 },
                { year: 2026, month: 11, total: 200 },
            ]),
        ).toEqual({
            total: 300,
            average: 100,
            peak: { year: 2026, month: 11, total: 200 },
        });
    });
});

describe("formatShare", () => {
    it.each([
        [0.3349, "33%"],
        [1, "100%"],
        [0.004, "<1%"],
        [0, "0%"],
    ])("shows %p as %s", (share, text) => {
        expect(formatShare(share)).toBe(text);
    });
});

describe("movingAverage", () => {
    it("averages each value with up to two before it", () => {
        expect(movingAverage([300, 0, 600, 300])).toEqual([300, 150, 300, 300]);
    });

    it("returns nothing for nothing", () => {
        expect(movingAverage([])).toEqual([]);
    });
});

describe("niceTicks", () => {
    it.each([
        [2_350_000, [0, 1_000_000, 2_000_000, 3_000_000]],
        [180_000, [0, 50_000, 100_000, 150_000, 200_000]],
        [1000, [0, 250, 500, 750, 1000]],
        [0, [0, 1]],
    ])("covers %p with round steps", (largest, ticks) => {
        expect(niceTicks(largest)).toEqual(ticks);
    });
});
