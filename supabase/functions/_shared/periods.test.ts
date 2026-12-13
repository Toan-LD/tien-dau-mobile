import { assertEquals, assertFalse } from "@std/assert";
import {
    comparablePeriodBefore,
    resolveEntryDate,
    resolvePeriod,
    vietnamToday,
    weekdayTitle,
} from "./periods.ts";

function assertPeriod(
    input: string,
    today: string,
    expectedRange: string,
    label?: string,
) {
    const result = resolvePeriod(input, today);
    if (!result.ok) throw new Error(`"${input}" bị từ chối: ${result.error}`);
    assertEquals(`${result.period.start}..${result.period.end}`, expectedRange);
    if (label !== undefined) assertEquals(result.period.label, label);
}

function assertEntryDate(input: string, today: string, expectedDate: string) {
    assertEquals(resolveEntryDate(input, today), {
        ok: true,
        date: expectedDate,
    });
}

function previousPeriod(range: string) {
    const [start, end] = range.split("..");
    return comparablePeriodBefore({ start, end, label: "" });
}

function assertPreviousPeriod(range: string, expectedRange: string) {
    const previous = previousPeriod(range);
    assertEquals(`${previous.start}..${previous.end}`, expectedRange);
}

Deno.test("vietnamToday dùng giờ Việt Nam", () => {
    assertEquals(vietnamToday(new Date("2026-11-05T16:59:59Z")), "2026-11-05");
    assertEquals(vietnamToday(new Date("2026-11-05T17:00:00Z")), "2026-11-06");
});

Deno.test("tuần bắt đầu thứ Hai", () => {
    assertPeriod(
        "this_week",
        "2026-11-06",
        "2026-11-02..2026-11-06",
        "Tuần này (02/11/2026 – 06/11/2026)",
    );
    assertPeriod("this_week", "2026-11-02", "2026-11-02..2026-11-02");
    assertPeriod("this_week", "2026-11-08", "2026-11-02..2026-11-08");
    assertPeriod(
        "last_week",
        "2026-11-06",
        "2026-10-26..2026-11-01",
        "Tuần trước (26/10/2026 – 01/11/2026)",
    );
    assertPeriod("last_week", "2026-01-02", "2025-12-22..2025-12-28");
});

Deno.test("ngày, tháng, năm", () => {
    assertPeriod(
        "today",
        "2026-11-06",
        "2026-11-06..2026-11-06",
        "Hôm nay, 06/11/2026",
    );
    assertPeriod(
        "yesterday",
        "2026-11-01",
        "2026-10-31..2026-10-31",
        "Hôm qua, 31/10/2026",
    );
    assertPeriod(
        "this_month",
        "2026-11-06",
        "2026-11-01..2026-11-06",
        "Tháng 11/2026 (01/11/2026 – 06/11/2026)",
    );
    assertPeriod(
        "last_month",
        "2026-01-15",
        "2025-12-01..2025-12-31",
        "Tháng 12/2025 (01/12/2025 – 31/12/2025)",
    );
    assertPeriod(
        "this_year",
        "2026-11-06",
        "2026-01-01..2026-11-06",
        "Năm 2026 (01/01/2026 – 06/11/2026)",
    );
    assertPeriod(
        "2026-10",
        "2026-11-06",
        "2026-10-01..2026-10-31",
        "Tháng 10/2026 (01/10/2026 – 31/10/2026)",
    );
    assertPeriod("2026-11", "2026-11-06", "2026-11-01..2026-11-06");
    assertPeriod("2028-02", "2026-11-06", "2028-02-01..2028-02-29");
    assertPeriod(
        "2026-11-03",
        "2026-11-06",
        "2026-11-03..2026-11-03",
        "Ngày 03/11/2026",
    );
    assertPeriod(
        "2026-10-01..2026-10-15",
        "2026-11-06",
        "2026-10-01..2026-10-15",
        "01/10/2026 – 15/10/2026",
    );
    assertEquals(weekdayTitle("2026-11-06"), "Thứ Sáu, 06/11/2026");
});

Deno.test("đầu vào sai trả lỗi", () => {
    for (const bad of [
        "",
        "last_decade",
        "2026-13",
        "2026-02-30",
        "2026-11-06..2026-11-01",
        "06/11/2026",
    ]) {
        const result = resolvePeriod(bad, "2026-11-06");
        assertEquals(result.ok, false);
    }
});

Deno.test("resolveEntryDate: today, yesterday, day_before_yesterday", () => {
    assertEntryDate("today", "2026-11-06", "2026-11-06");
    assertEntryDate("yesterday", "2026-11-01", "2026-10-31");
    assertEntryDate("day_before_yesterday", "2026-01-01", "2025-12-30");
});

Deno.test(
    "resolveEntryDate: thứ trong tuần là lần gần nhất không sau hôm nay",
    () => {
        assertEntryDate("friday", "2026-11-06", "2026-11-06");
        assertEntryDate("monday", "2026-11-06", "2026-11-02");
        assertEntryDate("saturday", "2026-11-06", "2026-10-31");
        assertEntryDate("sunday", "2026-11-02", "2026-11-01");
    },
);

Deno.test(
    "resolveEntryDate: DD/MM lùi về năm trước khi rơi vào tương lai",
    () => {
        assertEntryDate("3/11", "2026-11-06", "2026-11-03");
        assertEntryDate("30/12", "2027-01-02", "2026-12-30");
        assertEntryDate("06/11", "2026-11-06", "2026-11-06");
        assertEntryDate("29/02", "2026-11-06", "2024-02-29");
        assertFalse(resolveEntryDate("31/02", "2026-11-06").ok);
        assertFalse(resolveEntryDate("1/13", "2026-11-06").ok);
    },
);

Deno.test("resolveEntryDate: day:DD lùi về tháng gần nhất có ngày đó", () => {
    assertEntryDate("day:3", "2026-11-06", "2026-11-03");
    assertEntryDate("day:10", "2026-11-06", "2026-10-10");
    assertEntryDate("day:31", "2026-11-06", "2026-10-31");
    assertEntryDate("day:31", "2026-12-06", "2026-10-31");
    assertFalse(resolveEntryDate("day:32", "2026-11-06").ok);
});

Deno.test("resolveEntryDate: YYYY-MM-DD, từ chối tương lai và rác", () => {
    assertEntryDate("2026-10-20", "2026-11-06", "2026-10-20");
    const future = resolveEntryDate("2026-11-07", "2026-11-06");
    assertFalse(future.ok);
    assertEquals(!future.ok && future.error.includes("trong tương lai"), true);
    assertFalse(resolveEntryDate("2026-02-30", "2026-11-06").ok);
    assertFalse(resolveEntryDate("tomorrow", "2026-11-06").ok);
});

Deno.test("kỳ trước của tháng đang dở là cùng số ngày đầu tháng trước", () => {
    assertPreviousPeriod("2026-12-01..2026-12-13", "2026-11-01..2026-11-13");
    assertPreviousPeriod("2027-01-01..2027-01-10", "2026-12-01..2026-12-10");
    assertPreviousPeriod("2026-03-01..2026-03-30", "2026-02-01..2026-02-28");
});

Deno.test("kỳ trước của một tháng trọn là cả tháng liền trước", () => {
    assertPreviousPeriod("2026-11-01..2026-11-30", "2026-10-01..2026-10-31");
    assertPreviousPeriod("2026-02-01..2026-02-28", "2026-01-01..2026-01-31");
});

Deno.test("kỳ trước của năm đang dở là cùng kỳ năm trước", () => {
    assertPreviousPeriod("2026-01-01..2026-12-13", "2025-01-01..2025-12-13");
    assertPreviousPeriod("2028-01-01..2028-02-29", "2027-01-01..2027-02-28");
});

Deno.test("kỳ trước của một ngày hay một tuần là lùi đúng bảy ngày", () => {
    assertPreviousPeriod("2026-12-07..2026-12-09", "2026-11-30..2026-12-02");
    assertPreviousPeriod("2026-12-13..2026-12-13", "2026-12-06..2026-12-06");
});

Deno.test("kỳ trước của khoảng dài bất kỳ là khoảng bằng nó ngay trước", () => {
    assertPreviousPeriod("2026-10-10..2026-10-29", "2026-09-20..2026-10-09");
});

Deno.test("kỳ trước có nhãn ghi rõ ngày", () => {
    assertEquals(
        previousPeriod("2026-12-01..2026-12-13").label,
        "Cùng kỳ trước đó (01/11/2026 – 13/11/2026)",
    );
    assertEquals(
        previousPeriod("2026-12-13..2026-12-13").label,
        "Cùng kỳ trước đó (06/12/2026)",
    );
});
