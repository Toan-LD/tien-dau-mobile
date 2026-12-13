import type { TxType } from "@/lib/categories";
import type { Transaction } from "@/lib/transactions";

export type CategoryTotal = {
    categoryId: string | null;
    name: string;
    icon: string | null;
    total: number;
};
type MonthReport = {
    income: number;
    expense: number;
    balance: number;
    expenseByCategory: CategoryTotal[];
    incomeByCategory: CategoryTotal[];
};

function ofType(transactions: Transaction[], type: TxType): Transaction[] {
    return transactions.filter((transaction) => transaction.type === type);
}

function totalOf(transactions: Transaction[], type: TxType): number {
    return ofType(transactions, type).reduce(
        (total, transaction) => total + transaction.amount,
        0,
    );
}

export function sumByType(transactions: Transaction[]): {
    income: number;
    expense: number;
} {
    return {
        income: totalOf(transactions, "income"),
        expense: totalOf(transactions, "expense"),
    };
}

function groupByCategory(transactions: Transaction[]): CategoryTotal[] {
    const groups = new Map<string, CategoryTotal>();
    for (const transaction of transactions) {
        const key = transaction.categoryId ?? "";
        const group = groups.get(key);
        if (group) group.total += transaction.amount;
        else {
            groups.set(key, {
                categoryId: transaction.categoryId,
                name: transaction.category?.name ?? "Không phân loại",
                icon: transaction.category?.icon ?? null,
                total: transaction.amount,
            });
        }
    }
    return [...groups.values()].sort(
        (left, right) =>
            right.total - left.total || left.name.localeCompare(right.name),
    );
}

export function buildMonthReport(transactions: Transaction[]): MonthReport {
    const { income, expense } = sumByType(transactions);
    return {
        income,
        expense,
        balance: income - expense,
        expenseByCategory: groupByCategory(ofType(transactions, "expense")),
        incomeByCategory: groupByCategory(ofType(transactions, "income")),
    };
}

export type DonutSlice = {
    key: string;
    name: string;
    icon: string | null;
    total: number;
    share: number;
    slot: number | "other";
};

const DONUT_SLOTS = 5;

export function toDonutSlices(items: CategoryTotal[]): DonutSlice[] {
    const sum = items.reduce((s, c) => s + c.total, 0);
    if (sum === 0) return [];
    const slice = (c: CategoryTotal, slot: DonutSlice["slot"]): DonutSlice => ({
        key: c.categoryId ?? "none",
        name: c.name,
        icon: c.icon,
        total: c.total,
        share: c.total / sum,
        slot,
    });
    const top = items.slice(0, DONUT_SLOTS).map((c, i) => slice(c, i));
    const rest = items.slice(DONUT_SLOTS);
    if (rest.length === 0) return top;
    if (rest.length === 1) return [...top, slice(rest[0], "other")];
    const restTotal = rest.reduce((s, c) => s + c.total, 0);
    const other = { categoryId: "other", name: "Khác", icon: null };
    return [...top, slice({ ...other, total: restTotal }, "other")];
}

export type MonthTotal = { year: number; month: number; total: number };

export function monthlyTotals(
    rows: { date: string; amount: number }[],
    until: { year: number; month: number },
): MonthTotal[] {
    if (rows.length === 0) return [];
    const byMonth = new Map<string, number>();
    let first = rows[0].date.slice(0, 7);
    for (const r of rows) {
        const key = r.date.slice(0, 7);
        byMonth.set(key, (byMonth.get(key) ?? 0) + r.amount);
        if (key < first) first = key;
    }

    const [firstYear, firstMonth] = first.split("-").map(Number);
    const last = until.year * 12 + until.month - 1;
    const months: MonthTotal[] = [];
    for (let i = firstYear * 12 + firstMonth - 1; i <= last; i++) {
        const year = Math.floor(i / 12);
        const month = (i % 12) + 1;
        const key = `${year}-${String(month).padStart(2, "0")}`;
        months.push({ year, month, total: byMonth.get(key) ?? 0 });
    }
    return months;
}

export function historySummary(months: MonthTotal[]): {
    total: number;
    average: number;
    peak: MonthTotal | null;
} {
    const total = months.reduce((s, m) => s + m.total, 0);
    const peak = months.reduce<MonthTotal | null>(
        (best, m) => (best === null || m.total > best.total ? m : best),
        null,
    );
    return {
        total,
        average: months.length > 0 ? Math.round(total / months.length) : 0,
        peak,
    };
}

export function formatShare(share: number): string {
    const p = share * 100;
    if (p > 0 && p < 1) return "<1%";
    return `${Math.round(p)}%`;
}

export function movingAverage(values: number[], window = 3): number[] {
    return values.map((_, i) => {
        const from = Math.max(0, i - window + 1);
        const part = values.slice(from, i + 1);
        return Math.round(part.reduce((s, v) => s + v, 0) / part.length);
    });
}

export function niceTicks(max: number, steps = 4): number[] {
    if (max <= 0) return [0, 1];
    const rough = max / steps;
    const magnitude = 10 ** Math.floor(Math.log10(rough));
    const nice = [1, 2, 2.5, 5, 10].find((n) => n * magnitude >= rough) ?? 10;
    const step = nice * magnitude;
    const top = Math.ceil(max / step) * step;
    const ticks: number[] = [];
    for (let v = 0; v <= top + step / 2; v += step) ticks.push(Math.round(v));
    return ticks;
}
