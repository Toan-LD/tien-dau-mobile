import { Ionicons } from "@expo/vector-icons";

import { CATEGORY_ICON_KEYS, ioniconFor } from "../category-icons";

describe("category icons", () => {
    it("lists 38 unique keys", () => {
        expect(CATEGORY_ICON_KEYS).toHaveLength(38);
        expect(new Set(CATEGORY_ICON_KEYS).size).toBe(38);
    });

    it("maps keys to outline icons", () => {
        expect(ioniconFor("cafe")).toBe("cafe-outline");
        expect(ioniconFor("ellipsis")).toBe("ellipsis-horizontal-outline");
    });

    it.each(["📁", null, undefined])(
        "falls back to the default icon for %p",
        (key) => {
            expect(ioniconFor(key)).toBe("ellipsis-horizontal-outline");
        },
    );

    it("only uses icons that exist in Ionicons", () => {
        for (const key of CATEGORY_ICON_KEYS)
            expect(Ionicons.glyphMap).toHaveProperty(ioniconFor(key));
    });
});
