import { deleteWithUndo } from "@/lib/delete-with-undo";
import { deleteTransaction, restoreTransaction } from "@/lib/transactions";
import { makeTransaction } from "@/test-utils/fixtures";

jest.mock("@/lib/transactions", () => ({
    deleteTransaction: jest.fn(),
    restoreTransaction: jest.fn(),
}));

const transaction = makeTransaction();
const mockDelete = deleteTransaction as jest.Mock;
const mockRestore = restoreTransaction as jest.Mock;
let toast: { show: jest.Mock };
let onChanged: jest.Mock;

beforeEach(() => {
    mockDelete.mockReset().mockResolvedValue(undefined);
    mockRestore.mockReset().mockResolvedValue(undefined);
    toast = { show: jest.fn() };
    onChanged = jest.fn();
});

it("deletes, notifies, shows an undo toast", async () => {
    await expect(deleteWithUndo(transaction, toast, onChanged)).resolves.toBe(
        true,
    );
    expect(mockDelete).toHaveBeenCalledWith("tx-1");
    expect(onChanged).toHaveBeenCalledTimes(1);
    expect(toast.show).toHaveBeenCalledWith(
        expect.objectContaining({
            message: 'Đã xoá "phở"',
            actionLabel: "Hoàn tác",
            durationMs: 5000,
        }),
    );
});

it('falls back to category name, then "Không phân loại"', async () => {
    await deleteWithUndo({ ...transaction, note: null }, toast, onChanged);
    expect(toast.show.mock.calls[0][0].message).toBe('Đã xoá "Ăn uống"');
    await deleteWithUndo(
        { ...transaction, note: null, category: null },
        toast,
        onChanged,
    );
    expect(toast.show.mock.calls[1][0].message).toBe(
        'Đã xoá "Không phân loại"',
    );
});

it("restores exactly once even if the action fires twice", async () => {
    await deleteWithUndo(transaction, toast, onChanged);
    const { onAction } = toast.show.mock.calls[0][0];
    onAction();
    onAction();
    await Promise.resolve();
    expect(mockRestore).toHaveBeenCalledTimes(1);
    expect(mockRestore).toHaveBeenCalledWith(transaction);
    expect(onChanged).toHaveBeenCalledTimes(2);
});

it("toasts when undo fails", async () => {
    mockRestore.mockRejectedValue(new Error("x"));
    await deleteWithUndo(transaction, toast, onChanged);
    toast.show.mock.calls[0][0].onAction();
    await new Promise<void>((resolve) => setImmediate(resolve));
    expect(toast.show).toHaveBeenLastCalledWith({
        message: "Không hoàn tác được",
    });
    expect(onChanged).toHaveBeenCalledTimes(1);
});

it("toasts and skips onChanged when delete fails", async () => {
    mockDelete.mockRejectedValue(new Error("x"));
    await expect(deleteWithUndo(transaction, toast, onChanged)).resolves.toBe(
        false,
    );
    expect(toast.show).toHaveBeenCalledWith({ message: "Không xoá được" });
    expect(onChanged).not.toHaveBeenCalled();
});
