import type { useToast } from "@/components/ui/toast";
import {
    deleteTransaction,
    restoreTransaction,
    type Transaction,
} from "@/lib/transactions";

export async function deleteWithUndo(
    transaction: Transaction,
    toast: ReturnType<typeof useToast>,
    onChanged: () => void,
): Promise<boolean> {
    try {
        await deleteTransaction(transaction.id);
    } catch {
        toast.show({ message: "Không xoá được" });
        return false;
    }
    onChanged();

    let undone = false;
    toast.show({
        message: `Đã xoá "${transaction.note ?? transaction.category?.name ?? "Không phân loại"}"`,
        actionLabel: "Hoàn tác",
        durationMs: 5000,
        onAction: () => {
            if (undone) return;
            undone = true;
            restoreTransaction(transaction).then(onChanged, () =>
                toast.show({ message: "Không hoàn tác được" }),
            );
        },
    });
    return true;
}
