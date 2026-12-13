const pad = (value: number) => String(value).padStart(2, "0");

export function toLocalDateString(date: Date): string {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function todayLocal(now: Date = new Date()): string {
    return toLocalDateString(now);
}

export function resolveDate(picked: string | null, today: string): string {
    return picked ?? today;
}

export function parseLocalDate(date: string): Date {
    const [year, month, day] = date.split("-").map(Number);
    return new Date(year, month - 1, day);
}

export function addDays(date: string, days: number): string {
    const result = parseLocalDate(date);
    result.setDate(result.getDate() + days);
    return toLocalDateString(result);
}

export function monthRange(
    year: number,
    month: number,
): { start: string; end: string } {
    return {
        start: toLocalDateString(new Date(year, month - 1, 1)),
        end: toLocalDateString(new Date(year, month, 0)),
    };
}

export function formatDayTitle(date: string, today: string): string {
    const [year, month, day] = date.split("-");
    if (date === today) return `Hôm nay, ${day}/${month}`;
    if (date === addDays(today, -1)) return `Hôm qua, ${day}/${month}`;
    return `${day}/${month}/${year}`;
}

export function formatMonthTitle(year: number, month: number): string {
    return `Tháng ${month}/${year}`;
}

export function formatTime(iso: string): string {
    const date = new Date(iso);
    return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
