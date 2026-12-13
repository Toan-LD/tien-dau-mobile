export type Period = { start: string; end: string; label: string };
export type PeriodResult =
    { ok: true; period: Period } | { ok: false; error: string };
export type EntryDateResult =
    { ok: true; date: string } | { ok: false; error: string };

const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1000;
const WEEKDAYS = [
    "Chủ Nhật",
    "Thứ Hai",
    "Thứ Ba",
    "Thứ Tư",
    "Thứ Năm",
    "Thứ Sáu",
    "Thứ Bảy",
];
const WEEKDAY_NAMES =
    "sunday monday tuesday wednesday thursday friday saturday".split(" ");
const MAX_YEARS_BACK = 8;
const MAX_MONTHS_BACK = 12;
const SHORT_PERIOD_DAYS = 7;

const pad = (value: number, width = 2) => String(value).padStart(width, "0");

const failure = (error: string) => ({ ok: false as const, error });

function isoDate(year: number, month: number, day: number): string {
    return `${pad(year, 4)}-${pad(month)}-${pad(day)}`;
}

function toIsoDate(milliseconds: number): string {
    const date = new Date(milliseconds);
    return isoDate(
        date.getUTCFullYear(),
        date.getUTCMonth() + 1,
        date.getUTCDate(),
    );
}

function toMilliseconds(date: string): number {
    const [year, month, day] = date.split("-").map(Number);
    return Date.UTC(year, month - 1, day);
}

function weekdayIndex(date: string): number {
    return new Date(toMilliseconds(date)).getUTCDay();
}

export function addDays(date: string, days: number): string {
    return toIsoDate(toMilliseconds(date) + days * MILLISECONDS_PER_DAY);
}

function isValidDate(date: string): boolean {
    return (
        /^\d{4}-\d{2}-\d{2}$/.test(date) &&
        toIsoDate(toMilliseconds(date)) === date
    );
}

function lastDayOfMonth(year: number, month: number): string {
    return toIsoDate(Date.UTC(year, month, 0));
}

export function formatDate(date: string): string {
    const [year, month, day] = date.split("-");
    return `${day}/${month}/${year}`;
}

export function weekdayTitle(date: string): string {
    return `${WEEKDAYS[weekdayIndex(date)]}, ${formatDate(date)}`;
}

export function vietnamToday(now: Date): string {
    return new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Ho_Chi_Minh",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).format(now);
}

function found(start: string, end: string, label: string): PeriodResult {
    return { ok: true, period: { start, end, label } };
}

function range(prefix: string, start: string, end: string): PeriodResult {
    return found(
        start,
        end,
        `${prefix} (${formatDate(start)} – ${formatDate(end)})`,
    );
}

function monthPeriod(year: number, month: number, today: string): PeriodResult {
    const start = isoDate(year, month, 1);
    const lastDay = lastDayOfMonth(year, month);
    const end = start <= today && today < lastDay ? today : lastDay;
    return range(`Tháng ${pad(month)}/${pad(year, 4)}`, start, end);
}

export function resolvePeriod(input: string, today: string): PeriodResult {
    const [year, month] = today.split("-").map(Number);
    switch (input) {
        case "today":
            return found(today, today, `Hôm nay, ${formatDate(today)}`);
        case "yesterday": {
            const yesterday = addDays(today, -1);
            return found(
                yesterday,
                yesterday,
                `Hôm qua, ${formatDate(yesterday)}`,
            );
        }
        case "this_week":
        case "last_week": {
            const thisMonday = addDays(today, -((weekdayIndex(today) + 6) % 7));
            if (input === "this_week") {
                return range("Tuần này", thisMonday, today);
            }
            return range(
                "Tuần trước",
                addDays(thisMonday, -7),
                addDays(thisMonday, -1),
            );
        }
        case "this_month":
            return monthPeriod(year, month, today);
        case "last_month":
            return month === 1
                ? monthPeriod(year - 1, 12, today)
                : monthPeriod(year, month - 1, today);
        case "this_year":
            return range(`Năm ${year}`, isoDate(year, 1, 1), today);
    }

    if (/^\d{4}-(0[1-9]|1[0-2])$/.test(input)) {
        const [requestedYear, requestedMonth] = input.split("-").map(Number);
        return monthPeriod(requestedYear, requestedMonth, today);
    }
    if (isValidDate(input)) {
        return found(input, input, `Ngày ${formatDate(input)}`);
    }
    const parts = input.split("..");
    if (parts.length === 2 && parts.every(isValidDate)) {
        const [start, end] = parts;
        if (start > end) {
            return failure(
                `Khoảng thời gian không hợp lệ: "${input}". Ngày bắt đầu phải trước ngày kết thúc.`,
            );
        }
        return found(start, end, `${formatDate(start)} – ${formatDate(end)}`);
    }
    return failure(
        `Khoảng thời gian không hợp lệ: "${input}". Dùng một trong: today, yesterday, this_week, last_week, this_month, last_month, this_year, YYYY-MM, YYYY-MM-DD, YYYY-MM-DD..YYYY-MM-DD.`,
    );
}

export function comparablePeriodBefore(period: Period): Period {
    const [startYear, startMonth, startDay] = period.start
        .split("-")
        .map(Number);
    const [endYear, endMonth, endDay] = period.end.split("-").map(Number);
    const labelled = (start: string, end: string): Period => ({
        start,
        end,
        label:
            start === end
                ? `Cùng kỳ trước đó (${formatDate(start)})`
                : `Cùng kỳ trước đó (${formatDate(start)} – ${formatDate(end)})`,
    });
    const sameDayOrMonthEnd = (year: number, month: number): string => {
        const sameDay = isoDate(year, month, endDay);
        const monthEnd = lastDayOfMonth(year, month);
        return sameDay > monthEnd ? monthEnd : sameDay;
    };
    const startsOnFirstDay = startDay === 1;
    const withinOneYear = startYear === endYear;

    if (startsOnFirstDay && withinOneYear && startMonth === endMonth) {
        const previousYear = startMonth === 1 ? startYear - 1 : startYear;
        const previousMonth = startMonth === 1 ? 12 : startMonth - 1;
        const coversWholeMonth =
            period.end === lastDayOfMonth(endYear, endMonth);
        return labelled(
            isoDate(previousYear, previousMonth, 1),
            coversWholeMonth
                ? lastDayOfMonth(previousYear, previousMonth)
                : sameDayOrMonthEnd(previousYear, previousMonth),
        );
    }
    if (startsOnFirstDay && withinOneYear && startMonth === 1) {
        return labelled(
            isoDate(startYear - 1, 1, 1),
            sameDayOrMonthEnd(startYear - 1, endMonth),
        );
    }
    const days =
        (toMilliseconds(period.end) - toMilliseconds(period.start)) /
            MILLISECONDS_PER_DAY +
        1;
    const shift = days <= SHORT_PERIOD_DAYS ? SHORT_PERIOD_DAYS : days;
    return labelled(addDays(period.start, -shift), addDays(period.end, -shift));
}

function latestPastDate(
    candidates: string[],
    input: string,
    today: string,
): EntryDateResult {
    const date = candidates.find(
        (candidate) => isValidDate(candidate) && candidate <= today,
    );
    return date
        ? { ok: true, date }
        : failure(
              `Ngày không hợp lệ: "${input}". Dùng một trong: today, yesterday, day_before_yesterday, monday…sunday, DD/MM, day:DD, YYYY-MM-DD.`,
          );
}

function sameDayInPastYears(day: number, month: number, today: string) {
    const todayYear = Number(today.slice(0, 4));
    return Array.from({ length: MAX_YEARS_BACK + 1 }, (_, yearsBack) =>
        isoDate(todayYear - yearsBack, month, day),
    );
}

function sameDayInPastMonths(day: number, today: string) {
    const [todayYear, todayMonth] = today.split("-").map(Number);
    return Array.from({ length: MAX_MONTHS_BACK + 1 }, (_, monthsBack) => {
        const monthIndex = todayMonth - 1 - monthsBack;
        const year = todayYear + Math.floor(monthIndex / 12);
        return isoDate(year, (((monthIndex % 12) + 12) % 12) + 1, day);
    });
}

export function resolveEntryDate(
    input: string,
    today: string,
): EntryDateResult {
    switch (input) {
        case "today":
            return { ok: true, date: today };
        case "yesterday":
            return { ok: true, date: addDays(today, -1) };
        case "day_before_yesterday":
            return { ok: true, date: addDays(today, -2) };
    }

    const weekday = WEEKDAY_NAMES.indexOf(input);
    if (weekday >= 0) {
        const daysBack = (weekdayIndex(today) - weekday + 7) % 7;
        return { ok: true, date: addDays(today, -daysBack) };
    }

    const dayMonth = /^(\d{1,2})\/(\d{1,2})$/.exec(input);
    if (dayMonth) {
        const [, day, month] = dayMonth.map(Number);
        return latestPastDate(
            sameDayInPastYears(day, month, today),
            input,
            today,
        );
    }
    const dayOnly = /^day:(\d{1,2})$/.exec(input);
    if (dayOnly) {
        return latestPastDate(
            sameDayInPastMonths(Number(dayOnly[1]), today),
            input,
            today,
        );
    }
    if (isValidDate(input) && input > today) {
        return failure(
            `Ngày "${input}" nằm trong tương lai; hỏi lại người dùng. Hôm nay là ${today}.`,
        );
    }
    return latestPastDate([input], input, today);
}
