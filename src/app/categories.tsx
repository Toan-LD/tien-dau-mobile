import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { CategorySheet } from "@/components/categories/category-sheet";
import { SortableCategoryList } from "@/components/categories/sortable-category-list";
import { TypeToggle } from "@/components/type-toggle";
import { Button } from "@/components/ui/button";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { useToast } from "@/components/ui/toast";
import { Colors, Spacing } from "@/constants/theme";
import {
    deleteCategory,
    nextCategorySortOrder,
    reorderCategories,
    saveCategoryOrder,
    type Category,
    type TxType,
} from "@/lib/categories";
import {
    categoriesQuery,
    isWaitingForData,
    setCachedCategories,
    useRefreshOnFocus,
} from "@/lib/queries";

export default function CategoriesScreen() {
    const toast = useToast();
    const [type, setType] = useState<TxType>("expense");
    const [sheet, setSheet] = useState<{
        open: boolean;
        editing: Category | null;
    }>({ open: false, editing: null });
    const queryClient = useQueryClient();
    const query = useQuery(categoriesQuery(type));
    const categories = query.data ?? null;
    useRefreshOnFocus(categoriesQuery(type).queryKey);

    useEffect(() => {
        if (query.error)
            toast.show({ message: "Không tải được danh sách mục" });
    }, [query.error, toast]);

    const closeSheet = () =>
        setSheet((current) => ({ ...current, open: false }));

    const remove = async (category: Category) => {
        try {
            await deleteCategory(category.id);
            setCachedCategories(queryClient, category.type, (list) =>
                list.filter((existing) => existing.id !== category.id),
            );
            void queryClient.invalidateQueries({ queryKey: ["transactions"] });
            toast.show({ message: `Đã xoá mục "${category.name}"` });
        } catch {
            toast.show({ message: "Không xoá được, thử lại nhé" });
        }
    };

    const saving = useRef(Promise.resolve());
    const reorder = (ids: string[]) => {
        if (!categories) return;
        const next = reorderCategories(categories, ids);
        void queryClient.cancelQueries({ queryKey: ["categories", type] });
        setCachedCategories(queryClient, type, () => next);
        saving.current = saving.current
            .then(() => saveCategoryOrder(categories, next))
            .catch(() => {
                toast.show({ message: "Không lưu được thứ tự, thử lại nhé" });
                void queryClient.invalidateQueries({
                    queryKey: ["categories", type],
                });
            });
    };

    const confirmDelete = (category: Category) => {
        Alert.alert(
            `Xoá mục "${category.name}"?`,
            'Các khoản đã ghi trong mục này vẫn còn, và sẽ hiện là "Không phân loại".',
            [
                { text: "Huỷ", style: "cancel" },
                {
                    text: "Xoá",
                    style: "destructive",
                    onPress: () => remove(category),
                },
            ],
        );
    };

    return (
        <SafeAreaView edges={["bottom"]} style={styles.container}>
            <TypeToggle type={type} onChange={setType} />
            <View style={styles.listArea}>
                {categories !== null && categories.length === 0 ? (
                    <Text style={styles.empty}>Chưa có mục nào</Text>
                ) : (
                    <SortableCategoryList
                        items={categories ?? []}
                        onReorder={reorder}
                        onDelete={confirmDelete}
                        onEdit={(category) =>
                            setSheet({ open: true, editing: category })
                        }
                        footer={
                            <Text style={styles.hint}>
                                Nhấn vào một mục để sửa tên hoặc biểu tượng.
                                Nhấn giữ biểu tượng ≡ rồi kéo để đổi thứ tự. Mục
                                ở trên cùng hiện đầu tiên ở màn Ghi. Xoá một mục
                                không xoá các khoản đã ghi: chúng sẽ hiện là
                                &quot;Không phân loại&quot;.
                            </Text>
                        }
                    />
                )}
                <LoadingSpinner visible={isWaitingForData(query)} />
            </View>
            <Button
                variant="dashed"
                icon="add-outline"
                label={type === "expense" ? "Thêm mục chi" : "Thêm mục thu"}
                onPress={() => setSheet({ open: true, editing: null })}
                disabled={categories === null}
                style={styles.addButton}
            />

            <CategorySheet
                visible={sheet.open}
                type={type}
                nextSortOrder={nextCategorySortOrder(categories ?? [])}
                editing={sheet.editing}
                onClose={closeSheet}
                onSaved={(saved) => {
                    if (sheet.editing) {
                        setCachedCategories(queryClient, saved.type, (list) =>
                            list.map((existing) =>
                                existing.id === saved.id ? saved : existing,
                            ),
                        );
                        void queryClient.invalidateQueries({
                            queryKey: ["transactions"],
                        });
                        toast.show({ message: `Đã lưu mục "${saved.name}"` });
                    } else {
                        setCachedCategories(queryClient, saved.type, (list) => [
                            ...list,
                            saved,
                        ]);
                    }
                    closeSheet();
                }}
            />
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: Colors.background },
    listArea: { flex: 1 },
    empty: {
        flex: 1,
        textAlign: "center",
        marginTop: Spacing.four,
        fontSize: 14,
        color: Colors.textMuted,
    },
    hint: {
        marginTop: Spacing.two,
        marginBottom: Spacing.three,
        fontSize: 12,
        color: Colors.textMuted,
    },
    addButton: { margin: Spacing.three },
});
