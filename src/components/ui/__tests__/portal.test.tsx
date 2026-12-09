import { act, useLayoutEffect, useState } from "react";
import { TextInput } from "react-native";
import TestRenderer from "react-test-renderer";

import { Portal, PortalHost } from "@/components/ui/portal";

type Commit = { nativeText: string; value: string };

function ControlledInputStandIn({
    value,
    onChangeText,
    onCommit,
}: Readonly<{
    value: string;
    onChangeText(text: string): void;
    onCommit(commit: Commit): void;
}>) {
    const [nativeText, setNativeText] = useState(value);
    useLayoutEffect(() => {
        onCommit({ nativeText, value });
    });
    return (
        <TextInput
            onChangeText={(text) => {
                onChangeText(text);
                setNativeText(text);
            }}
        />
    );
}

function SheetWithControlledInput({
    onCommit,
}: Readonly<{ onCommit(commit: Commit): void }>) {
    const [draft, setDraft] = useState("a");
    return (
        <Portal>
            <ControlledInputStandIn
                value={draft}
                onChangeText={setDraft}
                onCommit={onCommit}
            />
        </Portal>
    );
}

describe("Portal", () => {
    it("delivers a parent's new props one render late to a child that also updates its own state", async () => {
        const commits: Commit[] = [];
        let renderer!: TestRenderer.ReactTestRenderer;
        await act(async () => {
            renderer = TestRenderer.create(
                <PortalHost>
                    <SheetWithControlledInput
                        onCommit={(commit) => commits.push(commit)}
                    />
                </PortalHost>,
            );
        });
        commits.length = 0;

        await act(async () => {
            renderer.root.findByType(TextInput).props.onChangeText("ab");
        });

        expect(commits).toEqual([
            { nativeText: "ab", value: "a" },
            { nativeText: "ab", value: "ab" },
        ]);
    });
});
