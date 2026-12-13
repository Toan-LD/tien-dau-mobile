import {
    createCategory,
    deleteCategory,
    DuplicateCategoryError,
    listCategories,
    nextCategorySortOrder,
    normalizeCategoryName,
    reorderCategories,
    saveCategoryOrder,
    updateCategory,
} from "@/lib/categories";
import { fake } from "@/test-utils/supabase-mock";

const coffeeRow = {
    id: "c1",
    name: "Cà phê",
    icon: "cafe",
    type: "expense",
    sort_order: 99,
};
const coffee = {
    id: "c1",
    name: "Cà phê",
    icon: "cafe",
    type: "expense",
    sortOrder: 99,
};

function category(id: string, sortOrder: number) {
    return { id, name: id, icon: null, type: "expense" as const, sortOrder };
}

describe("normalizeCategoryName", () => {
    it("trims and collapses whitespace", () => {
        expect(normalizeCategoryName("  Cà   phê ")).toBe("Cà phê");
    });
});

describe("createCategory", () => {
    const input = {
        name: " Cà   phê ",
        iconKey: "cafe",
        type: "expense" as const,
        sortOrder: 99,
    };

    it("inserts a normalized name with the user id and maps the row", async () => {
        fake.enqueue("categories", { data: coffeeRow });
        expect(await createCategory(input)).toEqual(coffee);
        expect(fake.lastInsert).toMatchObject({
            name: "Cà phê",
            icon: "cafe",
            type: "expense",
            sort_order: 99,
            user_id: "user-1",
        });
    });

    it("throws DuplicateCategoryError on unique violation", async () => {
        fake.enqueue("categories", { error: { code: "23505" } });
        await expect(
            createCategory({ ...input, name: "Ăn uống" }),
        ).rejects.toBeInstanceOf(DuplicateCategoryError);
    });

    it("throws without a session", async () => {
        fake.userId = null;
        await expect(createCategory(input)).rejects.toThrow();
    });
});

describe("listCategories", () => {
    it("filters by type and maps rows", async () => {
        fake.enqueue("categories", {
            data: [{ ...coffeeRow, type: "income", sort_order: 1 }],
        });
        expect(await listCategories("income")).toEqual([
            { ...coffee, type: "income", sortOrder: 1 },
        ]);
        expect(fake.callsTo("eq")).toContainEqual(["type", "income"]);
    });
});

describe("deleteCategory", () => {
    it("deletes the row by id", async () => {
        await deleteCategory("c1");
        expect(fake.callsTo("delete")).toHaveLength(1);
        expect(fake.callsTo("eq")).toContainEqual(["id", "c1"]);
    });

    it("throws when the delete fails", async () => {
        fake.enqueue("categories", { error: { code: "42501" } });
        await expect(deleteCategory("c1")).rejects.toBeTruthy();
    });
});

describe("nextCategorySortOrder", () => {
    it("starts at 1 for an empty list", () => {
        expect(nextCategorySortOrder([])).toBe(1);
    });

    it("goes after the highest sort order, whatever the list order", () => {
        expect(
            nextCategorySortOrder([
                category("a", 4),
                category("b", 9),
                category("c", 2),
            ]),
        ).toBe(10);
    });
});

describe("reorderCategories", () => {
    const inOrder = [category("a", 1), category("b", 2), category("c", 3)];

    it.each([
        [
            "puts categories in the dragged order and renumbers from 1",
            inOrder,
            ["c", "a", "b"],
            ["c", "a", "b"],
        ],
        [
            "renumbers ties and gaps so the new order sticks",
            [category("a", 0), category("b", 0), category("c", 7)],
            ["b", "a", "c"],
            ["b", "a", "c"],
        ],
        ["ignores unknown ids", inOrder, ["b", "x", "a", "c"], ["b", "a", "c"]],
    ])("%s", (_name, categories, order, expectedIds) => {
        expect(reorderCategories(categories, order)).toEqual(
            expectedIds.map((id, index) => category(id, index + 1)),
        );
    });
});

describe("saveCategoryOrder", () => {
    it("updates only rows whose sort order changed", async () => {
        await saveCategoryOrder(
            [category("a", 1), category("b", 2), category("c", 3)],
            [category("a", 1), category("c", 2), category("b", 3)],
        );
        expect(fake.callsTo("update")).toEqual([
            [{ sort_order: 2 }],
            [{ sort_order: 3 }],
        ]);
        expect(fake.callsTo("eq")).toEqual([
            ["id", "c"],
            ["id", "b"],
        ]);
    });

    it("throws when an update fails", async () => {
        fake.enqueue("categories", { error: { code: "42501" } });
        await expect(
            saveCategoryOrder(
                [category("a", 1), category("b", 2)],
                [category("b", 1), category("a", 2)],
            ),
        ).rejects.toBeTruthy();
    });
});

describe("updateCategory", () => {
    it("saves a normalized name and the icon, and maps the row", async () => {
        fake.enqueue("categories", {
            data: { ...coffeeRow, name: "Cà phê sáng", sort_order: 2 },
        });
        expect(
            await updateCategory("c1", {
                name: "  Cà phê   sáng ",
                iconKey: "cafe",
            }),
        ).toEqual({ ...coffee, name: "Cà phê sáng", sortOrder: 2 });
        expect(fake.callsTo("update")).toEqual([
            [{ name: "Cà phê sáng", icon: "cafe" }],
        ]);
        expect(fake.callsTo("eq")).toEqual([["id", "c1"]]);
    });

    it("reports a name already used by another category", async () => {
        fake.enqueue("categories", { error: { code: "23505" } });
        await expect(
            updateCategory("c1", { name: "Ăn uống", iconKey: "restaurant" }),
        ).rejects.toBeInstanceOf(DuplicateCategoryError);
    });
});
