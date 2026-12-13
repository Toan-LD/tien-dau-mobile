import {
    MAX_AMOUNT,
    formatAmountDigits,
    formatCompactVND,
    formatVND,
} from "../money";

describe("formatVND", () => {
    it.each([
        [30000, "30.000 đ"],
        [0, "0 đ"],
        [1234567, "1.234.567 đ"],
    ])("formats %p as %s", (amount, text) => {
        expect(formatVND(amount)).toBe(text);
    });
});

describe("formatAmountDigits", () => {
    it.each([
        [999999999999, "999.999.999.999"],
        [30000, "30.000"],
        [999, "999"],
        [0, "0"],
        [1000, "1.000"],
        [12345, "12.345"],
        [123456, "123.456"],
        [1234567, "1.234.567"],
        [1234.9, "1.234"],
        [-1234, "-1.234"],
        [-0.5, "0"],
    ])("formats %p as %s without a suffix", (amount, text) => {
        expect(formatAmountDigits(amount)).toBe(text);
    });
});

describe("formatCompactVND", () => {
    it.each([
        [2500000, "2,5tr"],
        [3200000, "3,2tr"],
        [13000000, "13tr"],
        [450000, "450k"],
        [1500, "1,5k"],
        [1200000000, "1,2 tỷ"],
        [999950, "1tr"],
        [999949, "999,9k"],
        [999999999, "1 tỷ"],
        [800, "800 đ"],
    ])("formats %p as %s", (amount, text) => {
        expect(formatCompactVND(amount)).toBe(text);
    });
});

it("caps amounts at 999_999_999_999", () => {
    expect(MAX_AMOUNT).toBe(999999999999);
});
