import { useState } from "react";
import { StyleSheet, TextInput, type TextInputProps } from "react-native";

import { Colors } from "@/constants/theme";

type Props = Omit<TextInputProps, "value" | "defaultValue"> & {
    initialValue: string;
    invalid?: boolean;
};

export function TextField({
    initialValue,
    invalid,
    style,
    ...inputProps
}: Readonly<Props>) {
    const [mountedValue] = useState(initialValue);

    return (
        <TextInput
            placeholderTextColor={Colors.textMuted}
            {...inputProps}
            defaultValue={mountedValue}
            style={[styles.input, invalid && styles.invalid, style]}
        />
    );
}

const styles = StyleSheet.create({
    input: {
        paddingHorizontal: 12,
        paddingVertical: 10,
        fontSize: 15,
        color: Colors.text,
        backgroundColor: Colors.background,
        borderWidth: 1,
        borderColor: Colors.border,
        borderRadius: 10,
    },
    invalid: { borderColor: Colors.danger },
});
