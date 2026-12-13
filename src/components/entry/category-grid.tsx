import { Ionicons } from "@expo/vector-icons";
import { ScrollView, StyleSheet } from "react-native";

import { CategoryIcon } from "@/components/category-icon";
import { CategoryTile } from "@/components/category-tile";
import { Colors, Spacing } from "@/constants/theme";
import type { Category } from "@/lib/categories";

type Props = {
    categories: Category[];
    selectedId: string | null;
    onSelect(id: string): void;
    onAdd(): void;
    addDisabled?: boolean;
};

export function CategoryGrid({
    categories,
    selectedId,
    onSelect,
    onAdd,
    addDisabled,
}: Readonly<Props>) {
    return (
        <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
        >
            {categories.map((category) => {
                const selected = category.id === selectedId;
                return (
                    <CategoryTile
                        key={category.id}
                        selected={selected}
                        onPress={() => onSelect(category.id)}
                        icon={
                            <CategoryIcon iconKey={category.icon} size={18} />
                        }
                        label={category.name}
                        labelStyle={selected && styles.nameSelected}
                    />
                );
            })}
            <CategoryTile
                dashed
                onPress={onAdd}
                disabled={addDisabled}
                icon={
                    <Ionicons
                        name="add-outline"
                        size={18}
                        color={Colors.textMuted}
                    />
                }
                label="Mục mới"
                labelStyle={styles.addName}
            />
        </ScrollView>
    );
}

const styles = StyleSheet.create({
    scroll: { flex: 1 },
    content: {
        flexDirection: "row",
        flexWrap: "wrap",
        paddingHorizontal: Spacing.two,
        paddingBottom: Spacing.two,
    },
    nameSelected: { fontWeight: "600" },
    addName: { color: Colors.textSecondary },
});
