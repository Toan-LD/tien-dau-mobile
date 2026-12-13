import { act } from "react";
import { TextInput } from "react-native";
import type TestRenderer from "react-test-renderer";

import { NoteSheet } from "@/components/entry/note-sheet";
import { Button } from "@/components/ui/button";
import { renderAsync } from "@/test-utils/fixtures";

jest.mock("@/components/ui/bottom-sheet", () => ({
    BottomSheet: ({
        visible,
        children,
    }: {
        visible: boolean;
        children: React.ReactNode;
    }) => (visible ? children : null),
}));
jest.mock("@/components/ui/button", () => ({ Button: () => null }));

type Renderer = TestRenderer.ReactTestRenderer;

const onDone = jest.fn();

function sheet(note: string, visible = true) {
    return <NoteSheet visible={visible} note={note} onDone={onDone} />;
}

async function type(renderer: Renderer, text: string) {
    await act(async () => {
        renderer.root.findByType(TextInput).props.onChangeText(text);
    });
}

async function pressDone(renderer: Renderer) {
    await act(async () => {
        renderer.root.findByType(Button).props.onPress();
    });
}

beforeEach(() => onDone.mockReset());

describe("NoteSheet", () => {
    it("does not write the typed text back into the native input", async () => {
        const renderer = await renderAsync(sheet("cà phê"));

        await type(renderer, "cà phê sữa");

        const input = renderer.root.findByType(TextInput);
        expect(input.props.value).toBeUndefined();
        expect(input.props.defaultValue).toBe("cà phê");
    });

    it("returns the trimmed text that was typed when Xong is pressed", async () => {
        const renderer = await renderAsync(sheet(""));

        await type(renderer, "  ăn sáng với bạn ");
        await pressDone(renderer);

        expect(onDone).toHaveBeenCalledWith("ăn sáng với bạn");
    });

    it("returns the note unchanged when nothing was typed", async () => {
        const renderer = await renderAsync(sheet("cà phê"));

        await pressDone(renderer);

        expect(onDone).toHaveBeenCalledWith("cà phê");
    });

    it("starts from the saved note again each time it opens", async () => {
        const renderer = await renderAsync(sheet("cà phê"));
        await type(renderer, "gõ dở rồi bỏ");

        await act(async () => renderer.update(sheet("cà phê", false)));
        await act(async () => renderer.update(sheet("cà phê")));
        await pressDone(renderer);

        expect(onDone).toHaveBeenCalledWith("cà phê");
    });
});
