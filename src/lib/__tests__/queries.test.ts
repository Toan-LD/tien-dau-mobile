import { QueryClient } from "@tanstack/react-query";

import {
    dayQuery,
    findCachedTransaction,
    isWaitingForData,
    monthQuery,
    transactionQuery,
} from "@/lib/queries";
import { makeTransaction } from "@/test-utils/fixtures";

// gcTime Infinity: no 5-minute cleanup timer, so Jest can exit.
function newClient() {
    return new QueryClient({
        defaultOptions: { queries: { gcTime: Infinity } },
    });
}

describe("findCachedTransaction", () => {
    it("finds a row in a cached day list", () => {
        const client = newClient();
        client.setQueryData(dayQuery("2026-11-05").queryKey, [
            makeTransaction({ id: "a", date: "2026-11-05" }),
            makeTransaction({ id: "b", date: "2026-11-05" }),
        ]);
        expect(findCachedTransaction(client, "b")?.id).toBe("b");
    });

    it("also looks in cached month lists", () => {
        const client = newClient();
        client.setQueryData(monthQuery(2026, 10).queryKey, [
            makeTransaction({ id: "m", date: "2026-10-02" }),
        ]);
        expect(findCachedTransaction(client, "m")?.date).toBe("2026-10-02");
    });

    it("returns undefined when nothing is cached", () => {
        expect(findCachedTransaction(newClient(), "x")).toBeUndefined();
    });
});

it("keeps the edit-screen query out of the transactions group", () => {
    // Invalidating ["transactions"] after a delete must not refetch it.
    expect(transactionQuery("a").queryKey[0]).not.toBe("transactions");
    expect(dayQuery("2026-11-05").queryKey[0]).toBe("transactions");
});

describe("isWaitingForData", () => {
    it.each([
        ["loading something not on screen yet", { isFetching: true }, true],
        [
            "loading a new period behind placeholder data",
            { isFetching: true, isPlaceholderData: true, data: [] },
            true,
        ],
        [
            "a quiet refresh of data already shown",
            { isFetching: true, data: [] },
            false,
        ],
        ["nothing loading with data", { data: [] }, false],
        ["nothing loading without data", {}, false],
    ])("%s → %p", (_name, query, expected) => {
        expect(
            isWaitingForData({
                isFetching: false,
                isPlaceholderData: false,
                data: undefined,
                ...query,
            }),
        ).toBe(expected);
    });
});
