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

const WEEKDAY_NAMES = [
    "sunday",
    "monday",
    "tuesday",
    "wednesday",
    "thursday",
    "friday",
    "saturday",
];
const MAX_YEARS_BACK = 8;
const MAX_MONTHS_BACK = 12;

const pad = (value: number, width = 2) => String(value).padStart(width, "0");

function toIsoDate(milliseconds: number): string {
    const date = new Date(milliseconds);
    return `${pad(date.getUTCFullYear(), 4)}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

function toMilliseconds(date: string): number {
    const [year, month, day] = date.split("-").map(Number);
    return Date.UTC(year, month - 1, day);
}

function addDays(date: string, days: number): string {
    return toIsoDate(toMilliseconds(date) + days * MILLISECONDS_PER_DAY);
}

function isValidDate(date: string): boolean {
    return (
        /^\d{4}-\d{2}-\d{2}$/.test(date) &&
        toIsoDate(toMilliseconds(date)) === date
    );
}

function isValidMonth(month: string): boolean {
    return /^\d{4}-(0[1-9]|1[0-2])$/.test(month);
}

function lastDayOfMonth(year: number, month: number): string {
    return toIsoDate(Date.UTC(year, month, 0));
}

export function formatDate(date: string): string {
    const [year, month, day] = date.split("-");
    return `${day}/${month}/${year}`;
}

export function weekdayTitle(date: string): string {
    const weekdayIndex = new Date(toMilliseconds(date)).getUTCDay();
    return `${WEEKDAYS[weekdayIndex]}, ${formatDate(date)}`;
}

export function vietnamToday(now: Date): string {
    return new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Ho_Chi_Minh",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).format(now);
}

function range(prefix: string, start: string, end: string): PeriodResult {
    return {
        ok: true,
        period: {
            start,
            end,
            label: `${prefix} (${formatDate(start)} – ${formatDate(end)})`,
        },
    };
}

function monthPeriod(year: number, month: number, today: string): PeriodResult {
    const start = `${pad(year, 4)}-${pad(month)}-01`;
    const lastDay = lastDayOfMonth(year, month);
    const end = start <= today && today < lastDay ? today : lastDay;
    return range(`Tháng ${pad(month)}/${pad(year, 4)}`, start, end);
}

function invalid(input: string, detail?: string): PeriodResult {
    return {
        ok: false,
        error:
            detail ??
            `Khoảng thời gian không hợp lệ: "${input}". Dùng một trong: today, yesterday, this_week, last_week, this_month, last_month, this_year, YYYY-MM, YYYY-MM-DD, YYYY-MM-DD..YYYY-MM-DD.`,
    };
}

export function resolvePeriod(input: string, today: string): PeriodResult {
    const [year, month] = today.split("-").map(Number);
    const single = (date: string, label: string): PeriodResult => ({
        ok: true,
        period: { start: date, end: date, label },
    });

    switch (input) {
        case "today":
            return single(today, `Hôm nay, ${formatDate(today)}`);
        case "yesterday": {
            const yesterday = addDays(today, -1);
            return single(yesterday, `Hôm qua, ${formatDate(yesterday)}`);
        }
        case "this_week":
        case "last_week": {
            const sinceMonday =
                (new Date(toMilliseconds(today)).getUTCDay() + 6) % 7;
            const thisMonday = addDays(today, -sinceMonday);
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
            return range(`Năm ${year}`, `${pad(year, 4)}-01-01`, today);
    }

    if (isValidMonth(input)) {
        const [requestedYear, requestedMonth] = input.split("-").map(Number);
        return monthPeriod(requestedYear, requestedMonth, today);
    }
    if (isValidDate(input)) {
        return single(input, `Ngày ${formatDate(input)}`);
    }
    const parts = input.split("..");
    if (parts.length === 2 && parts.every(isValidDate)) {
        const [start, end] = parts;
        if (start > end) {
            return invalid(
                input,
                `Khoảng thời gian không hợp lệ: "${input}". Ngày bắt đầu phải trước ngày kết thúc.`,
            );
        }
        return {
            ok: true,
            period: {
                start,
                end,
                label: `${formatDate(start)} – ${formatDate(end)}`,
            },
        };
    }
    return invalid(input);
}

const SHORT_PERIOD_DAYS = 7;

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
        const sameDay = `${pad(year, 4)}-${pad(month)}-${pad(endDay)}`;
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
            `${pad(previousYear, 4)}-${pad(previousMonth)}-01`,
            coversWholeMonth
                ? lastDayOfMonth(previousYear, previousMonth)
                : sameDayOrMonthEnd(previousYear, previousMonth),
        );
    }
    if (startsOnFirstDay && withinOneYear && startMonth === 1) {
        return labelled(
            `${pad(startYear - 1, 4)}-01-01`,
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

const ENTRY_DATE_FORMS =
    "today, yesterday, day_before_yesterday, monday…sunday, DD/MM, day:DD, YYYY-MM-DD";

function invalidEntryDate(input: string, detail?: string): EntryDateResult {
    return {
        ok: false,
        error:
            detail ??
            `Ngày không hợp lệ: "${input}". Dùng một trong: ${ENTRY_DATE_FORMS}.`,
    };
}

function latestDayMonth(
    day: number,
    month: number,
    today: string,
): string | null {
    const todayYear = Number(today.slice(0, 4));
    for (let year = todayYear; year >= todayYear - MAX_YEARS_BACK; year--) {
        const candidate = `${pad(year, 4)}-${pad(month)}-${pad(day)}`;
        if (isValidDate(candidate) && candidate <= today) return candidate;
    }
    return null;
}

function latestDayOfMonth(day: number, today: string): string | null {
    const [todayYear, todayMonth] = today.split("-").map(Number);
    for (let monthsBack = 0; monthsBack <= MAX_MONTHS_BACK; monthsBack++) {
        const monthIndex = todayMonth - 1 - monthsBack;
        const year = todayYear + Math.floor(monthIndex / 12);
        const month = (((monthIndex % 12) + 12) % 12) + 1;
        const candidate = `${pad(year, 4)}-${pad(month)}-${pad(day)}`;
        if (isValidDate(candidate) && candidate <= today) return candidate;
    }
    return null;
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

    const weekdayIndex = WEEKDAY_NAMES.indexOf(input);
    if (weekdayIndex >= 0) {
        const todayIndex = new Date(toMilliseconds(today)).getUTCDay();
        const daysBack = (todayIndex - weekdayIndex + 7) % 7;
        return { ok: true, date: addDays(today, -daysBack) };
    }

    const dayMonth = /^(\d{1,2})\/(\d{1,2})$/.exec(input);
    if (dayMonth) {
        const date = latestDayMonth(
            Number(dayMonth[1]),
            Number(dayMonth[2]),
            today,
        );
        return date ? { ok: true, date } : invalidEntryDate(input);
    }

    const dayOnly = /^day:(\d{1,2})$/.exec(input);
    if (dayOnly) {
        const date = latestDayOfMonth(Number(dayOnly[1]), today);
        return date ? { ok: true, date } : invalidEntryDate(input);
    }

    if (isValidDate(input)) {
        if (input > today) {
            return invalidEntryDate(
                input,
                `Ngày "${input}" nằm trong tương lai; hỏi lại người dùng. Hôm nay là ${today}.`,
            );
        }
        return { ok: true, date: input };
    }
    return invalidEntryDate(input);
}
