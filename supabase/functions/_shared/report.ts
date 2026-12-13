import { UNCATEGORIZED } from "./categories.ts";
import { formatChange, formatShare, formatVND } from "./money.ts";
import { formatDate } from "./periods.ts";
import type { Transaction, TransactionType } from "./types.ts";

function ofType(transactions: Transaction[], type: TransactionType) {
    return transactions.filter((transaction) => transaction.type === type);
}

function totalOf(transactions: Transaction[], type: TransactionType) {
    return ofType(transactions, type).reduce(
        (runningTotal, transaction) => runningTotal + transaction.amount,
        0,
    );
}

function categoryTotals(transactions: Transaction[], type: TransactionType) {
    const totals = new Map<string, { total: number; count: number }>();
    for (const transaction of ofType(transactions, type)) {
        const name = transaction.categoryName ?? UNCATEGORIZED;
        const entry = totals.get(name) ?? { total: 0, count: 0 };
        entry.total += transaction.amount;
        entry.count += 1;
        totals.set(name, entry);
    }
    return totals;
}

export function summarize(transactions: Transaction[]) {
    const expense = totalOf(transactions, "expense");
    const income = totalOf(transactions, "income");
    return {
        expense: formatVND(expense),
        income: formatVND(income),
        balance: formatVND(income - expense),
        count: transactions.length,
    };
}

export function byCategory(transactions: Transaction[], type: TransactionType) {
    const totals = categoryTotals(transactions, type);
    const whole = totalOf(transactions, type);
    const categories = [...totals.entries()]
        .sort(([leftName, left], [rightName, right]) =>
            right.total !== left.total
                ? right.total - left.total
                : leftName.localeCompare(rightName, "vi"),
        )
        .map(([name, { total, count }]) => ({
            name,
            total: formatVND(total),
            share: formatShare(total, whole),
            count,
        }));
    return { total: formatVND(whole), categories };
}

export function compare(
    previous: Transaction[],
    current: Transaction[],
    type: TransactionType,
    breakdown: boolean,
): {
    base_total: string;
    total: string;
    change: string;
    biggest_increases?: { name: string; change: string }[];
    biggest_decreases?: { name: string; change: string }[];
} {
    const previousTotal = totalOf(previous, type);
    const total = totalOf(current, type);
    const result = {
        base_total: formatVND(previousTotal),
        total: formatVND(total),
        change: formatChange(previousTotal, total),
    };
    if (!breakdown) return result;

    const before = categoryTotals(previous, type);
    const after = categoryTotals(current, type);
    const moves = [...new Set([...before.keys(), ...after.keys()])]
        .map((name) => {
            const beforeTotal = before.get(name)?.total ?? 0;
            const afterTotal = after.get(name)?.total ?? 0;
            return {
                name,
                difference: afterTotal - beforeTotal,
                change: formatChange(beforeTotal, afterTotal),
            };
        })
        .filter((move) => move.difference !== 0);
    const biggest = (direction: 1 | -1) =>
        moves
            .filter((move) => move.difference * direction > 0)
            .sort(
                (left, right) =>
                    (right.difference - left.difference) * direction ||
                    left.name.localeCompare(right.name, "vi"),
            )
            .slice(0, 3)
            .map(({ name, change }) => ({ name, change }));
    return {
        ...result,
        biggest_increases: biggest(1),
        biggest_decreases: biggest(-1),
    };
}

export function listTransactions(
    transactions: Transaction[],
    sort: "newest" | "largest",
    limit: number,
) {
    const newestFirst = (left: Transaction, right: Transaction) =>
        right.date.localeCompare(left.date) ||
        right.createdAt.localeCompare(left.createdAt);
    const sorted = [...transactions].sort(
        sort === "largest"
            ? (left, right) =>
                  right.amount - left.amount || newestFirst(left, right)
            : newestFirst,
    );
    const items = sorted.slice(0, limit).map((transaction) => ({
        date: formatDate(transaction.date),
        kind: transaction.type === "expense" ? "chi" : "thu",
        category: transaction.categoryName ?? UNCATEGORIZED,
        amount: formatVND(transaction.amount),
        note: transaction.note,
    }));
    return { total_count: transactions.length, shown: items.length, items };
}

const REVIEW_LIST_SIZE = 5;

export function spendingReview(
    previous: Transaction[],
    current: Transaction[],
) {
    return {
        ...summarize(current),
        compared_to_previous: compare(previous, current, "expense", true),
        top_categories: byCategory(current, "expense").categories.slice(
            0,
            REVIEW_LIST_SIZE,
        ),
        largest_expenses: listTransactions(
            ofType(current, "expense"),
            "largest",
            REVIEW_LIST_SIZE,
        ).items,
    };
}
