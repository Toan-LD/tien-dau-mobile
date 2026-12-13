import type { ComponentProps, ReactNode } from "react";
import {
    StyleSheet,
    Text,
    View,
    type StyleProp,
    type TextStyle,
} from "react-native";

import { SelectableTile } from "@/components/ui/selectable-tile";
import { Colors } from "@/constants/theme";

type Props = Omit<
    ComponentProps<typeof SelectableTile>,
    "radius" | "style" | "children"
> & {
    icon: ReactNode;
    label: string;
    labelStyle?: StyleProp<TextStyle>;
};

export function CategoryTile({
    icon,
    label,
    labelStyle,
    ...tileProps
}: Readonly<Props>) {
    return (
        <View style={styles.cell}>
            <SelectableTile radius="small" style={styles.tile} {...tileProps}>
                {icon}
                <Text style={[styles.label, labelStyle]} numberOfLines={1}>
                    {label}
                </Text>
            </SelectableTile>
        </View>
    );
}

const styles = StyleSheet.create({
    cell: { width: "25%", padding: 3 },
    tile: { gap: 2, paddingVertical: 6, paddingHorizontal: 2 },
    label: { fontSize: 11, color: Colors.text },
});
