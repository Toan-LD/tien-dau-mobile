import type { ChatCompletionTool } from "openai/resources/chat/completions";
import {
    matchCategory,
    normalizeName,
    UNCATEGORIZED,
} from "../_shared/categories.ts";
import { formatVND, parseAmount } from "../_shared/money.ts";
import type { Period } from "../_shared/periods.ts";
import {
    comparablePeriodBefore,
    resolveEntryDate,
    resolvePeriod,
    weekdayTitle,
} from "../_shared/periods.ts";
import {
    byCategory,
    compare,
    listTransactions,
    spendingReview,
    summarize,
} from "../_shared/report.ts";
import type {
    CategoryRef,
    Transaction,
    TransactionType,
} from "../_shared/types.ts";

export type CardStatus = "open" | "saved" | "dismissed" | "replaced";
export type CardState = { number: number; status: CardStatus };
export type ToolResult = { name: string; content: string };
export type ProposedDraft = {
    type: TransactionType;
    amount: number;
    categoryId: string;
    categoryName: string;
    date: string;
    note: string | null;
    replaces: number | null;
};

export type ToolContext = {
    today: string;
    categories: CategoryRef[];
    cards: CardState[];
    drafts: ProposedDraft[];
    loadTransactions(start: string, end: string): Promise<Transaction[]>;
};

const MAX_DRAFTS_PER_REPLY = 5;
const MAX_NOTE_LENGTH = 200;
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 20;

const ENTRY_DATE_FORMS =
    'today (mặc định), yesterday, day_before_yesterday, monday…sunday (lần gần nhất không sau hôm nay), DD/MM (người dùng nói ngày và tháng), day:DD (người dùng chỉ nói "ngày 3"), YYYY-MM-DD (người dùng nói đủ năm)';

const DRAFT_NOTE_FOR_REPLY =
    "Thẻ nháp đã hiện cho người dùng; họ cần bấm Lưu để ghi. Đừng nói là đã ghi.";

const PERIOD_DESCRIPTION =
    "Khoảng thời gian, một trong: today, yesterday, this_week, last_week, this_month, last_month, this_year, YYYY-MM (một tháng), YYYY-MM-DD (một ngày), YYYY-MM-DD..YYYY-MM-DD (một khoảng). Tuần bắt đầu từ thứ Hai. Không tự tính ngày: dùng dạng có sẵn khi được.";

const CATEGORY_DESCRIPTION =
    'Tên mục như người dùng thấy (ví dụ "Ăn uống"); không phân biệt hoa thường và dấu. "Không phân loại" là các khoản chưa có mục.';

const PERIOD_PROPERTY = { type: "string", description: PERIOD_DESCRIPTION };

const TYPE_PROPERTY = {
    type: "string",
    enum: ["expense", "income"],
    description: "expense là chi, income là thu.",
};

function tool(
    name: string,
    description: string,
    properties: Record<string, object>,
    required: string[],
): ChatCompletionTool {
    return {
        type: "function",
        function: {
            name,
            description,
            parameters: { type: "object", properties, required },
        },
    };
}

export const TOOL_DEFINITIONS: ChatCompletionTool[] = [
    tool(
        "get_summary",
        "Tổng chi, tổng thu, số còn lại (thu trừ chi) và số khoản trong một khoảng thời gian. Dùng cho câu hỏi tổng quát như 'tháng này tiêu bao nhiêu', 'còn lại bao nhiêu'.",
        { period: PERIOD_PROPERTY },
        ["period"],
    ),
    tool(
        "get_by_category",
        "Tổng tiền, phần trăm và số khoản của từng mục chi hoặc thu trong một khoảng thời gian, sắp từ lớn tới nhỏ. Dùng cho câu hỏi như 'tiêu nhiều nhất vào đâu', 'mục nào chiếm bao nhiêu'.",
        { period: PERIOD_PROPERTY, type: TYPE_PROPERTY },
        ["period", "type"],
    ),
    tool(
        "compare_periods",
        "So sánh tổng chi hoặc thu của hai khoảng thời gian; `base_period` là kỳ để so (thường là kỳ trước), `period` là kỳ đang hỏi. Trả về tổng của hai kỳ, chênh lệch và phần trăm. Không truyền `category` thì kèm các mục tăng, giảm nhiều nhất; truyền `category` thì chỉ so riêng mục đó.",
        {
            base_period: {
                type: "string",
                description: `Kỳ để so (thường là kỳ trước). ${PERIOD_DESCRIPTION}`,
            },
            period: {
                type: "string",
                description: `Kỳ đang hỏi. ${PERIOD_DESCRIPTION}`,
            },
            type: TYPE_PROPERTY,
            category: {
                type: "string",
                description: `Không bắt buộc: chỉ so riêng một mục. ${CATEGORY_DESCRIPTION}`,
            },
        },
        ["base_period", "period", "type"],
    ),
    tool(
        "list_transactions",
        "Liệt kê từng khoản chi/thu cụ thể (ngày, mục, số tiền, mô tả) trong một khoảng thời gian, kèm tổng số khoản khớp. Dùng khi người dùng hỏi khoản cụ thể như 'khoản lớn nhất', 'các lần mua cà phê', 'mấy khoản gần đây'.",
        {
            period: PERIOD_PROPERTY,
            type: {
                ...TYPE_PROPERTY,
                description:
                    "Không bắt buộc: expense là chi, income là thu. Bỏ trống thì lấy cả hai.",
            },
            category: {
                type: "string",
                description: `Không bắt buộc: chỉ lấy một mục. ${CATEGORY_DESCRIPTION}`,
            },
            sort: {
                type: "string",
                enum: ["newest", "largest"],
                description:
                    "newest là mới nhất trước (mặc định), largest là số tiền lớn nhất trước.",
            },
            limit: {
                type: "integer",
                description: `Số khoản tối đa trả về, mặc định ${DEFAULT_LIMIT}, tối đa ${MAX_LIMIT}.`,
            },
        },
        ["period"],
    ),
    tool(
        "get_spending_review",
        "Tổng quan chi tiêu của một khoảng thời gian trong một lần gọi: tổng chi, tổng thu, số còn lại; so với cùng kỳ trước đó (`previous_period`, server tự chọn) kèm các mục tăng, giảm nhiều nhất; năm mục chi lớn nhất kèm phần trăm và số khoản; năm khoản chi lớn nhất. Dùng khi người dùng xin nhận xét, lời khuyên, hoặc hỏi chung như 'tháng này tôi tiêu thế nào', 'nên bớt ở đâu', 'làm sao tiết kiệm'.",
        { period: PERIOD_PROPERTY },
        ["period"],
    ),
    tool(
        "list_categories",
        "Danh sách tên các mục chi và thu của người dùng. Dùng khi người dùng hỏi có những mục nào, hoặc khi cần biết tên mục đúng.",
        {
            type: {
                ...TYPE_PROPERTY,
                description:
                    "Không bắt buộc: expense là mục chi, income là mục thu. Bỏ trống thì trả cả hai.",
            },
        },
        [],
    ),
    tool(
        "propose_transaction",
        "Soạn một thẻ nháp ghi khoản chi/thu để người dùng xem lại và bấm Lưu. Không ghi gì cả. Gọi một lần cho mỗi khoản; tối đa 5 thẻ mỗi câu trả lời. Chỉ gọi khi người dùng nhờ ghi, hoặc đang trả lời/sửa khoản vừa bàn.",
        {
            type: TYPE_PROPERTY,
            amount: {
                type: "string",
                description:
                    'Số tiền đúng như người dùng gõ, ví dụ "30k", "1tr2", "30.000"; không tự đổi.',
            },
            category: {
                type: "string",
                description:
                    'Tên một mục có sẵn cùng loại, khớp nhất với khoản (ví dụ "Ăn uống"); không phân biệt hoa thường và dấu. Không dùng "Không phân loại".',
            },
            date: {
                type: "string",
                description: `Ngày của khoản, một trong: ${ENTRY_DATE_FORMS}. Người dùng không nói ngày thì bỏ trống. Không tự tính ngày, năm hay tháng.`,
            },
            note: {
                type: "string",
                description:
                    'Mô tả ngắn, là phần người dùng nói về khoản đó ("ăn sáng"), không phải cả câu. Không có thì bỏ trống.',
            },
            replaces: {
                type: "integer",
                description:
                    "Số của thẻ đang sửa, lấy từ dòng [Thẻ N: ...] trong lịch sử. Chỉ truyền khi người dùng sửa một thẻ đã soạn.",
            },
        },
        ["type", "amount", "category"],
    ),
];

type Arguments = Record<string, unknown>;

class ToolInputError extends Error {}

function requireSuccess<Success extends { ok: true }>(
    result: Success | { ok: false; error: string },
): Success {
    if (!result.ok) throw new ToolInputError(result.error);
    return result as Success;
}

function parseArguments(rawArguments: string): Arguments {
    let parsed: unknown;
    try {
        parsed = JSON.parse(rawArguments || "{}");
    } catch {
        throw new ToolInputError("Tham số không phải JSON hợp lệ.");
    }
    if (
        typeof parsed !== "object" ||
        parsed === null ||
        Array.isArray(parsed)
    ) {
        throw new ToolInputError("Tham số phải là một đối tượng JSON.");
    }
    return parsed as Arguments;
}

function readOptionalText(
    argumentsObject: Arguments,
    name: string,
): string | undefined {
    const value = argumentsObject[name];
    if (value === undefined || value === null) return undefined;
    if (typeof value !== "string" || value.trim() === "") {
        throw new ToolInputError(`Tham số "${name}" phải là chuỗi không rỗng.`);
    }
    return value;
}

function readText(argumentsObject: Arguments, name: string): string {
    const value = readOptionalText(argumentsObject, name);
    if (value === undefined) {
        throw new ToolInputError(`Thiếu tham số bắt buộc "${name}".`);
    }
    return value;
}

function readOptionalType(
    argumentsObject: Arguments,
): TransactionType | undefined {
    const value = argumentsObject.type;
    if (value === undefined || value === null) return undefined;
    if (value !== "expense" && value !== "income") {
        throw new ToolInputError(
            'Tham số "type" phải là "expense" hoặc "income".',
        );
    }
    return value;
}

function readType(argumentsObject: Arguments): TransactionType {
    const type = readOptionalType(argumentsObject);
    if (type === undefined) {
        throw new ToolInputError(
            'Thiếu tham số bắt buộc "type" (expense hoặc income).',
        );
    }
    return type;
}

function readPeriod(
    argumentsObject: Arguments,
    name: string,
    today: string,
): Period {
    return requireSuccess(resolvePeriod(readText(argumentsObject, name), today))
        .period;
}

function readSort(argumentsObject: Arguments): "newest" | "largest" {
    const value = argumentsObject.sort ?? "newest";
    if (value !== "newest" && value !== "largest") {
        throw new ToolInputError(
            'Tham số "sort" phải là "newest" hoặc "largest".',
        );
    }
    return value;
}

function readLimit(argumentsObject: Arguments): number {
    const value = argumentsObject.limit ?? DEFAULT_LIMIT;
    if (typeof value !== "number" || !Number.isInteger(value)) {
        throw new ToolInputError('Tham số "limit" phải là số nguyên.');
    }
    return Math.min(Math.max(value, 1), MAX_LIMIT);
}

function matchCategoryIds(
    categoryName: string | undefined,
    context: ToolContext,
    type: TransactionType | undefined,
): (string | null)[] | undefined {
    if (categoryName === undefined) return undefined;
    return requireSuccess(matchCategory(categoryName, context.categories, type))
        .ids;
}

function inCategories(
    transactions: Transaction[],
    ids: (string | null)[] | undefined,
): Transaction[] {
    if (!ids) return transactions;
    return transactions.filter((transaction) =>
        ids.includes(transaction.categoryId),
    );
}

function load(context: ToolContext, period: Period): Promise<Transaction[]> {
    return context.loadTransactions(period.start, period.end);
}

async function getSummary(argumentsObject: Arguments, context: ToolContext) {
    const period = readPeriod(argumentsObject, "period", context.today);
    return {
        period: period.label,
        ...summarize(await load(context, period)),
    };
}

async function getByCategory(argumentsObject: Arguments, context: ToolContext) {
    const period = readPeriod(argumentsObject, "period", context.today);
    const type = readType(argumentsObject);
    return {
        period: period.label,
        type,
        ...byCategory(await load(context, period), type),
    };
}

async function comparePeriods(
    argumentsObject: Arguments,
    context: ToolContext,
) {
    const basePeriod = readPeriod(
        argumentsObject,
        "base_period",
        context.today,
    );
    const period = readPeriod(argumentsObject, "period", context.today);
    const type = readType(argumentsObject);
    const categoryName = readOptionalText(argumentsObject, "category");
    const ids = matchCategoryIds(categoryName, context, type);
    const [previous, current] = await Promise.all([
        load(context, basePeriod),
        load(context, period),
    ]);
    return {
        base_period: basePeriod.label,
        period: period.label,
        ...(categoryName !== undefined && { category: categoryName }),
        ...compare(
            inCategories(previous, ids),
            inCategories(current, ids),
            type,
            ids === undefined,
        ),
    };
}

async function listMatchingTransactions(
    argumentsObject: Arguments,
    context: ToolContext,
) {
    const period = readPeriod(argumentsObject, "period", context.today);
    const type = readOptionalType(argumentsObject);
    const categoryName = readOptionalText(argumentsObject, "category");
    const sort = readSort(argumentsObject);
    const limit = readLimit(argumentsObject);
    const ids = matchCategoryIds(categoryName, context, type);
    const transactions = (await load(context, period)).filter(
        (transaction) => !type || transaction.type === type,
    );
    return {
        period: period.label,
        ...listTransactions(inCategories(transactions, ids), sort, limit),
    };
}

async function getSpendingReview(
    argumentsObject: Arguments,
    context: ToolContext,
) {
    const period = readPeriod(argumentsObject, "period", context.today);
    const previousPeriod = comparablePeriodBefore(period);
    const [previous, current] = await Promise.all([
        load(context, previousPeriod),
        load(context, period),
    ]);
    return {
        period: period.label,
        previous_period: previousPeriod.label,
        ...spendingReview(previous, current),
    };
}

function listCategories(argumentsObject: Arguments, context: ToolContext) {
    const type = readOptionalType(argumentsObject);
    const namesOf = (wanted: TransactionType) =>
        context.categories
            .filter((category) => category.type === wanted)
            .map((category) => category.name);
    return {
        ...(type !== "income" && { expense: namesOf("expense") }),
        ...(type !== "expense" && { income: namesOf("income") }),
    };
}

function readNote(argumentsObject: Arguments): string | null {
    const value = argumentsObject.note;
    if (value === undefined || value === null) return null;
    if (typeof value !== "string") {
        throw new ToolInputError('Tham số "note" phải là chuỗi.');
    }
    const collapsed = value
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, MAX_NOTE_LENGTH);
    return collapsed === "" ? null : collapsed;
}

function readReplaces(
    argumentsObject: Arguments,
    cards: CardState[],
): number | null {
    const value = argumentsObject.replaces;
    if (value === undefined || value === null) return null;
    if (typeof value !== "number" || !Number.isInteger(value) || value < 1) {
        throw new ToolInputError(
            'Tham số "replaces" phải là số thứ tự thẻ (số nguyên dương).',
        );
    }
    const card = cards.find((candidate) => candidate.number === value);
    if (!card) {
        throw new ToolInputError(
            `Không có thẻ ${value} trong cuộc trò chuyện; kiểm tra lại "replaces".`,
        );
    }
    if (card.status === "saved") {
        throw new ToolInputError(
            `Thẻ ${value} đã được lưu; không soạn lại, bảo người dùng sửa khoản đó ở tab Danh sách.`,
        );
    }
    return card.status === "open" ? value : null;
}

function proposeTransaction(argumentsObject: Arguments, context: ToolContext) {
    const type = readType(argumentsObject);
    const { amount } = requireSuccess(
        parseAmount(readText(argumentsObject, "amount")),
    );
    const categoryName = readText(argumentsObject, "category");
    if (normalizeName(categoryName) === normalizeName(UNCATEGORIZED)) {
        throw new ToolInputError(
            `Không soạn được thẻ với mục "${UNCATEGORIZED}": khoản ghi phải có mục. Chọn mục có sẵn khớp nhất hoặc hỏi người dùng.`,
        );
    }
    const [categoryId] = requireSuccess(
        matchCategory(categoryName, context.categories, type),
    ).ids;
    const category = context.categories.find(
        (candidate) => candidate.id === categoryId,
    );
    if (categoryId === null || !category) {
        throw new ToolInputError(`Không có mục "${categoryName}".`);
    }
    const { date } = requireSuccess(
        resolveEntryDate(
            readOptionalText(argumentsObject, "date") ?? "today",
            context.today,
        ),
    );
    const note = readNote(argumentsObject);
    const replaces = readReplaces(argumentsObject, context.cards);
    if (context.drafts.length >= MAX_DRAFTS_PER_REPLY) {
        throw new ToolInputError(
            `Mỗi lần chỉ soạn tối đa ${MAX_DRAFTS_PER_REPLY} thẻ; bảo người dùng gửi tiếp phần còn lại.`,
        );
    }

    context.drafts.push({
        type,
        amount,
        categoryId,
        categoryName: category.name,
        date,
        note,
        replaces,
    });
    const card = [
        `${type === "expense" ? "Chi" : "Thu"} ${formatVND(amount)}`,
        category.name,
        weekdayTitle(date),
        note,
    ]
        .filter(Boolean)
        .join(" · ");
    return {
        card,
        note_for_reply: DRAFT_NOTE_FOR_REPLY,
        ...(replaces !== null && { replaces }),
    };
}

const TOOL_HANDLERS: Record<
    string,
    (argumentsObject: Arguments, context: ToolContext) => object
> = {
    get_summary: getSummary,
    get_by_category: getByCategory,
    compare_periods: comparePeriods,
    list_transactions: listMatchingTransactions,
    get_spending_review: getSpendingReview,
    list_categories: listCategories,
    propose_transaction: proposeTransaction,
};

export function replyForDraftsOnly(results: ToolResult[]): string | null {
    if (results.length === 0) return null;
    for (const result of results) {
        if (result.name !== "propose_transaction") return null;
        if ("error" in JSON.parse(result.content)) return null;
    }
    if (results.length === 1) return "Bạn kiểm tra thẻ rồi bấm Lưu nhé.";
    return `Mình soạn ${results.length} thẻ, bạn kiểm tra từng thẻ rồi bấm Lưu nhé.`;
}

export async function runTool(
    name: string,
    rawArguments: string,
    context: ToolContext,
): Promise<string> {
    if (!Object.hasOwn(TOOL_HANDLERS, name)) {
        return JSON.stringify({ error: `Không có công cụ ${name}` });
    }
    try {
        const handler = TOOL_HANDLERS[name];
        return JSON.stringify(
            await handler(parseArguments(rawArguments), context),
        );
    } catch (error) {
        if (error instanceof ToolInputError) {
            return JSON.stringify({ error: error.message });
        }
        throw error;
    }
}
