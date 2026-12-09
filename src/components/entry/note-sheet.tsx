import { useState } from "react";
import { StyleSheet } from "react-native";

import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/text-field";
import { Spacing } from "@/constants/theme";
import { MAX_NOTE_LENGTH } from "@/lib/transactions";

type Props = {
    visible: boolean;
    note: string;
    onDone(note: string): void;
};

export function NoteSheet({ visible, note, onDone }: Readonly<Props>) {
    const [draft, setDraft] = useState(note);
    const [openCount, setOpenCount] = useState(0);
    const [wasVisible, setWasVisible] = useState(visible);
    if (visible !== wasVisible) {
        setWasVisible(visible);
        if (visible) {
            setDraft(note);
            setOpenCount(openCount + 1);
        }
    }

    const done = () => onDone(draft.trim());

    return (
        <BottomSheet visible={visible} onClose={done} title="Mô tả">
            <TextField
                key={openCount}
                initialValue={note}
                onChangeText={setDraft}
                placeholder="Thêm mô tả"
                multiline
                autoFocus
                maxLength={MAX_NOTE_LENGTH}
                style={styles.input}
            />
            <Button label="Xong" onPress={done} style={styles.button} />
        </BottomSheet>
    );
}

const styles = StyleSheet.create({
    input: {
        minHeight: 88,
        maxHeight: 160,
        textAlignVertical: "top",
        paddingVertical: 12,
    },
    button: { marginTop: Spacing.three },
});
