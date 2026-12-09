import { act } from "react";
import { TextInput } from "react-native";
import TestRenderer from "react-test-renderer";

import { NoteSheet } from "@/components/entry/note-sheet";
import { Button } from "@/components/ui/button";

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
jest.mock("@/lib/supabase", () => ({
    supabase: jest.requireActual("@/test-utils/supabase-mock").fakeSupabase,
}));

async function renderSheet(element: React.ReactElement) {
    let renderer!: TestRenderer.ReactTestRenderer;
    await act(async () => {
        renderer = TestRenderer.create(element);
    });
    return renderer;
}

async function type(renderer: TestRenderer.ReactTestRenderer, text: string) {
    await act(async () => {
        renderer.root.findByType(TextInput).props.onChangeText(text);
    });
}

describe("NoteSheet", () => {
    it("does not write the typed text back into the native input", async () => {
        const renderer = await renderSheet(
            <NoteSheet visible note="cà phê" onDone={() => {}} />,
        );

        await type(renderer, "cà phê sữa");

        const input = renderer.root.findByType(TextInput);
        expect(input.props.value).toBeUndefined();
        expect(input.props.defaultValue).toBe("cà phê");
    });

    it("returns the trimmed text that was typed when Xong is pressed", async () => {
        const onDone = jest.fn();
        const renderer = await renderSheet(
            <NoteSheet visible note="" onDone={onDone} />,
        );

        await type(renderer, "  ăn sáng với bạn ");
        await act(async () => {
            renderer.root.findByType(Button).props.onPress();
        });

        expect(onDone).toHaveBeenCalledWith("ăn sáng với bạn");
    });

    it("returns the note unchanged when nothing was typed", async () => {
        const onDone = jest.fn();
        const renderer = await renderSheet(
            <NoteSheet visible note="cà phê" onDone={onDone} />,
        );

        await act(async () => {
            renderer.root.findByType(Button).props.onPress();
        });

        expect(onDone).toHaveBeenCalledWith("cà phê");
    });

    it("starts from the saved note again each time it opens", async () => {
        const onDone = jest.fn();
        const renderer = await renderSheet(
            <NoteSheet visible note="cà phê" onDone={onDone} />,
        );
        await type(renderer, "gõ dở rồi bỏ");

        await act(async () => {
            renderer.update(
                <NoteSheet visible={false} note="cà phê" onDone={onDone} />,
            );
        });
        await act(async () => {
            renderer.update(
                <NoteSheet visible note="cà phê" onDone={onDone} />,
            );
        });
        await act(async () => {
            renderer.root.findByType(Button).props.onPress();
        });

        expect(onDone).toHaveBeenCalledWith("cà phê");
    });
});
