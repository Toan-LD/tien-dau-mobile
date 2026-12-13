import { Ionicons } from "@expo/vector-icons";
import { useQuery } from "@tanstack/react-query";
import { Fragment, useState, type ReactNode } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";

import { CategoryIcon } from "@/components/category-icon";
import { CategoryTile } from "@/components/category-tile";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { Colors, Spacing } from "@/constants/theme";
import type { Category } from "@/lib/categories";
import { NO_CATEGORY } from "@/lib/periods";
import { categoriesQuery } from "@/lib/queries";

type Props = {
    visible: boolean;
    selected: string[];
    onApply(ids: string[]): void;
    onClose(): void;
};

type FilterOption = { id: string; name: string; icon: ReactNode };

const NO_CATEGORY_OPTION: FilterOption = {
    id: NO_CATEGORY,
    name: "Không phân loại",
    icon: <Ionicons name="help-circle-outline" size={18} color={Colors.icon} />,
};

function toOption(category: Category): FilterOption {
    return {
        id: category.id,
        name: category.name,
        icon: <CategoryIcon iconKey={category.icon} size={18} />,
    };
}

export function CategoryFilterSheet({
    visible,
    selected,
    onApply,
    onClose,
}: Readonly<Props>) {
    const expense = useQuery(categoriesQuery("expense")).data ?? [];
    const income = useQuery(categoriesQuery("income")).data ?? [];

    const [draft, setDraft] = useState<string[]>(selected);
    const [wasVisible, setWasVisible] = useState(visible);
    if (visible !== wasVisible) {
        setWasVisible(visible);
        if (visible) setDraft(selected);
    }

    const toggle = (id: string) =>
        setDraft((list) =>
            list.includes(id)
                ? list.filter((listedId) => listedId !== id)
                : [...list, id],
        );

    const sections = [
        { title: "Chi", options: expense.map(toOption) },
        { title: "Thu", options: income.map(toOption) },
        { title: "Chưa có mục", options: [NO_CATEGORY_OPTION] },
    ];

    return (
        <BottomSheet visible={visible} onClose={onClose} title="Lọc theo mục">
            <ScrollView style={styles.scroll}>
                {sections.map(
                    ({ title, options }) =>
                        options.length > 0 && (
                            <Fragment key={title}>
                                <Text style={styles.sectionTitle}>{title}</Text>
                                <View style={styles.grid}>
                                    {options.map((option) => (
                                        <CategoryTile
                                            key={option.id}
                                            selected={draft.includes(option.id)}
                                            onPress={() => toggle(option.id)}
                                            accessibilityLabel={option.name}
                                            icon={option.icon}
                                            label={option.name}
                                        />
                                    ))}
                                </View>
                            </Fragment>
                        ),
                )}
            </ScrollView>
            <View style={styles.actions}>
                <Button
                    variant="dashed"
                    label="Bỏ lọc"
                    onPress={() => onApply([])}
                    style={styles.action}
                />
                <Button
                    label={
                        draft.length > 0
                            ? `Áp dụng (${draft.length})`
                            : "Áp dụng"
                    }
                    onPress={() => onApply(draft)}
                    style={styles.action}
                />
            </View>
        </BottomSheet>
    );
}

const styles = StyleSheet.create({
    scroll: { maxHeight: 420 },
    sectionTitle: {
        fontSize: 12,
        fontWeight: "600",
        color: Colors.textSecondary,
        marginTop: Spacing.two,
        marginBottom: Spacing.one,
    },
    grid: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -3 },
    actions: {
        flexDirection: "row",
        gap: Spacing.two,
        marginTop: Spacing.three,
    },
    action: { flex: 1 },
});
