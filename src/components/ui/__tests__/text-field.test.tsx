import { act } from "react";
import { TextInput } from "react-native";
import TestRenderer from "react-test-renderer";

import { TextField } from "@/components/ui/text-field";

async function renderField(element: React.ReactElement) {
    let renderer!: TestRenderer.ReactTestRenderer;
    await act(async () => {
        renderer = TestRenderer.create(element);
    });
    return renderer;
}

describe("TextField", () => {
    it("hands the starting text to the native input once and never controls it", async () => {
        const renderer = await renderField(
            <TextField initialValue="cà phê" onChangeText={() => {}} />,
        );
        const input = renderer.root.findByType(TextInput);

        expect(input.props.defaultValue).toBe("cà phê");
        expect(input.props.value).toBeUndefined();
    });

    it("keeps the starting text it was mounted with when the prop changes later", async () => {
        const renderer = await renderField(
            <TextField initialValue="cà phê" onChangeText={() => {}} />,
        );
        await act(async () => {
            renderer.update(
                <TextField initialValue="trà đá" onChangeText={() => {}} />,
            );
        });

        const input = renderer.root.findByType(TextInput);
        expect(input.props.defaultValue).toBe("cà phê");
    });

    it("reports what the user types", async () => {
        const onChangeText = jest.fn();
        const renderer = await renderField(
            <TextField initialValue="" onChangeText={onChangeText} />,
        );

        await act(async () => {
            renderer.root.findByType(TextInput).props.onChangeText("ăn sáng");
        });

        expect(onChangeText).toHaveBeenCalledWith("ăn sáng");
    });
});
