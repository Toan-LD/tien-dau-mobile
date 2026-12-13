import { act } from "react";
import { TextInput } from "react-native";

import { TextField } from "@/components/ui/text-field";
import { renderAsync } from "@/test-utils/fixtures";

describe("TextField", () => {
    it("hands the starting text to the native input once and never controls it", async () => {
        const renderer = await renderAsync(
            <TextField initialValue="cà phê" onChangeText={() => {}} />,
        );
        const input = renderer.root.findByType(TextInput);

        expect(input.props.defaultValue).toBe("cà phê");
        expect(input.props.value).toBeUndefined();
    });

    it("keeps the starting text it was mounted with when the prop changes later", async () => {
        const renderer = await renderAsync(
            <TextField initialValue="cà phê" onChangeText={() => {}} />,
        );
        await act(async () =>
            renderer.update(
                <TextField initialValue="trà đá" onChangeText={() => {}} />,
            ),
        );

        expect(renderer.root.findByType(TextInput).props.defaultValue).toBe(
            "cà phê",
        );
    });

    it("reports what the user types", async () => {
        const onChangeText = jest.fn();
        const renderer = await renderAsync(
            <TextField initialValue="" onChangeText={onChangeText} />,
        );

        await act(async () =>
            renderer.root.findByType(TextInput).props.onChangeText("ăn sáng"),
        );

        expect(onChangeText).toHaveBeenCalledWith("ăn sáng");
    });
});
