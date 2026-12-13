import { toLocalDateString } from "@/lib/dates";

export type YearMonth = { year: number; month: number };

export type CalendarDay = { date: string; inMonth: boolean };

export function monthGrid(year: number, month: number): CalendarDay[][] {
    const daysBeforeMonday = (new Date(year, month - 1, 1).getDay() + 6) % 7;
    return Array.from({ length: 6 }, (_week, weekIndex) =>
        Array.from({ length: 7 }, (_day, dayIndex) => {
            const date = new Date(
                year,
                month - 1,
                weekIndex * 7 + dayIndex - daysBeforeMonday + 1,
            );
            return {
                date: toLocalDateString(date),
                inMonth: date.getMonth() === month - 1,
            };
        }),
    );
}

export function shiftMonth(value: YearMonth, months: number): YearMonth {
    const date = new Date(value.year, value.month - 1 + months, 1);
    return { year: date.getFullYear(), month: date.getMonth() + 1 };
}

export function yearMonthOf(date: string): YearMonth {
    const [year, month] = date.split("-").map(Number);
    return { year, month };
}
