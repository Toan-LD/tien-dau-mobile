type Result = {
    data: unknown;
    error: { code?: string; message?: string } | null;
};

const CHAIN_METHODS = [
    "select",
    "insert",
    "update",
    "delete",
    "eq",
    "is",
    "in",
    "gte",
    "lte",
    "order",
    "limit",
];

export const fake = {
    userId: "user-1" as string | null,
    queue: {} as Record<string, Result[]>,
    calls: [] as { method: string; args: unknown[] }[],
    reset() {
        this.userId = "user-1";
        this.queue = {};
        this.calls = [];
    },
    enqueue(table: string, result: Partial<Result>) {
        (this.queue[table] ??= []).push({ data: null, error: null, ...result });
    },
    callsTo(method: string) {
        return this.calls
            .filter((call) => call.method === method)
            .map((call) => call.args);
    },
    get lastInsert(): unknown {
        return this.callsTo("insert").at(-1)?.[0];
    },
};

function queryBuilder(table: string) {
    const settle = () =>
        Promise.resolve(
            fake.queue[table]?.shift() ?? { data: null, error: null },
        );
    const builder: Record<string, unknown> = {
        single: settle,
        maybeSingle: settle,
        then: (
            resolve: (result: Result) => unknown,
            reject: (error: unknown) => unknown,
        ) => settle().then(resolve, reject),
    };
    for (const method of CHAIN_METHODS) {
        builder[method] = (...args: unknown[]) => {
            fake.calls.push({ method, args });
            return builder;
        };
    }
    return builder;
}

export const fakeSupabase = {
    from: (table: string) => {
        fake.calls.push({ method: "from", args: [table] });
        return queryBuilder(table);
    },
    auth: {
        getSession: () =>
            Promise.resolve({
                data: {
                    session: fake.userId
                        ? {
                              user: { id: fake.userId },
                              access_token: "access-token",
                          }
                        : null,
                },
                error: null,
            }),
    },
};
