export const MAX_AMOUNT = 999_999_999_999;

export function formatAmountDigits(amount: number): string {
    const whole = Math.trunc(amount);
    const digits = String(Math.abs(whole)).replace(/\B(?=(\d{3})+$)/g, ".");
    return (whole < 0 ? "-" : "") + digits;
}

export function formatVND(amount: number): string {
    return `${formatAmountDigits(amount)} đ`;
}

function roundToOneDecimal(value: number): number {
    return Math.round(value * 10) / 10;
}

function compact(value: number): string {
    return roundToOneDecimal(value).toString().replace(".", ",");
}

export function formatCompactVND(amount: number): string {
    if (amount < 1e3) return formatVND(amount);
    if (amount >= 1e9 || roundToOneDecimal(amount / 1e6) >= 1000)
        return `${compact(amount / 1e9)} tỷ`;
    if (amount >= 1e6 || roundToOneDecimal(amount / 1e3) >= 1000)
        return `${compact(amount / 1e6)}tr`;
    return `${compact(amount / 1e3)}k`;
}
