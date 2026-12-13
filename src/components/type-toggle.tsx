import type { StyleProp, ViewStyle } from "react-native";

import { SegmentedControl } from "@/components/ui/segmented-control";
import type { TxType } from "@/lib/categories";

const OPTIONS = [
    { value: "expense", label: "Chi" },
    { value: "income", label: "Thu" },
] as const;

type Props = {
    type: TxType;
    onChange(type: TxType): void;
    style?: StyleProp<ViewStyle>;
};

export function TypeToggle({ type, onChange, style }: Readonly<Props>) {
    return (
        <SegmentedControl
            options={OPTIONS}
            value={type}
            onChange={onChange}
            style={style}
        />
    );
}
