import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useIsFocused, useRouter } from "expo-router";
import { useEffect } from "react";
import { LayoutAnimation } from "react-native";

import { useToast } from "@/components/ui/toast";
import { deleteWithUndo } from "@/lib/delete-with-undo";
import {
    findCachedTransaction,
    removeCachedTransaction,
    transactionQuery,
} from "@/lib/queries";
import type { Transaction } from "@/lib/transactions";

export function useTransaction(id: string): Transaction | null {
    const router = useRouter();
    const toast = useToast();
    const queryClient = useQueryClient();
    const focused = useIsFocused();
    const query = useQuery({
        ...transactionQuery(id),
        placeholderData: () => findCachedTransaction(queryClient, id),
    });
    const transaction = query.data ?? null;
    const failed = query.isError;
    const deletedElsewhere =
        query.isSuccess && !query.isPlaceholderData && !transaction;

    useEffect(() => {
        if (!focused || !(failed || deletedElsewhere)) return;
        if (failed) toast.show({ message: "Không tải được khoản này" });
        router.back();
    }, [focused, failed, deletedElsewhere, router, toast]);

    return transaction;
}

const REFLOW = LayoutAnimation.create(
    180,
    LayoutAnimation.Types.easeInEaseOut,
    LayoutAnimation.Properties.opacity,
);

export function useDeleteTransaction() {
    const toast = useToast();
    const queryClient = useQueryClient();

    return (transaction: Transaction) => {
        LayoutAnimation.configureNext(REFLOW);
        removeCachedTransaction(queryClient, transaction.id);
        void deleteWithUndo(transaction, toast, () => {}).then((deleted) => {
            if (!deleted)
                void queryClient.invalidateQueries({
                    queryKey: ["transactions"],
                });
        });
    };
}
