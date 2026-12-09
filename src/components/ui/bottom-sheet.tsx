import { useEffect, useRef, useState, type ReactNode } from "react";
import {
    BackHandler,
    Keyboard,
    Platform,
    Pressable,
    StyleSheet,
    Text,
    useWindowDimensions,
    View,
    type StyleProp,
    type ViewStyle,
} from "react-native";
import Animated, {
    Easing,
    FadeIn,
    useAnimatedStyle,
    useSharedValue,
    withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";

import { Portal } from "@/components/ui/portal";
import { Colors, Spacing } from "@/constants/theme";

const OPEN = { duration: 240, easing: Easing.out(Easing.cubic) };
const CLOSE = { duration: 180, easing: Easing.in(Easing.cubic) };
const CONTENT_IN = FadeIn.duration(160);
const KEYBOARD_MOVE_MILLISECONDS = 250;
const KEYBOARD_EASING = Easing.out(Easing.cubic);
const KEYBOARD_SHOW_EVENT =
    Platform.OS === "ios" ? "keyboardWillShow" : "keyboardDidShow";
const KEYBOARD_HIDE_EVENT =
    Platform.OS === "ios" ? "keyboardWillHide" : "keyboardDidHide";

function keyboardOverlap(containerHeight: number, keyboardTop: number) {
    return Math.max(containerHeight - keyboardTop, 0);
}

type Props = {
    visible: boolean;
    onClose(): void;
    title: string;
    children: React.ReactNode;
    deferContent?: boolean;
    bodyStyle?: StyleProp<ViewStyle>;
};

export function BottomSheet({
    visible,
    onClose,
    title,
    children,
    deferContent,
    bodyStyle,
}: Readonly<Props>) {
    const insets = useSafeAreaInsets();
    const { height: windowHeight } = useWindowDimensions();
    const progress = useSharedValue(0);
    const sheetHeight = useSharedValue(windowHeight);
    const keyboardLift = useSharedValue(0);
    const containerHeight = useRef(windowHeight);

    const [mounted, setMounted] = useState(visible);
    if (visible && !mounted) setMounted(true);
    const [ready, setReady] = useState(false);

    useEffect(() => {
        const hide = () => {
            setMounted(false);
            setReady(false);
        };
        if (visible) {
            progress.set(
                withTiming(1, OPEN, (finished) => {
                    if (finished) scheduleOnRN(setReady, true);
                }),
            );
        } else {
            progress.set(
                withTiming(0, CLOSE, (finished) => {
                    if (finished) scheduleOnRN(hide);
                }),
            );
        }
    }, [visible, progress]);

    useEffect(() => {
        if (!visible) return;
        const sub = BackHandler.addEventListener("hardwareBackPress", () => {
            onClose();
            return true;
        });
        return () => sub.remove();
    }, [visible, onClose]);

    useEffect(() => {
        if (!visible) return;
        return () => Keyboard.dismiss();
    }, [visible]);

    useEffect(() => {
        if (!mounted) return;
        const showSubscription = Keyboard.addListener(
            KEYBOARD_SHOW_EVENT,
            (event) => {
                keyboardLift.set(
                    withTiming(
                        keyboardOverlap(
                            containerHeight.current,
                            event.endCoordinates.screenY,
                        ),
                        {
                            duration:
                                event.duration || KEYBOARD_MOVE_MILLISECONDS,
                            easing: KEYBOARD_EASING,
                        },
                    ),
                );
            },
        );
        const hideSubscription = Keyboard.addListener(
            KEYBOARD_HIDE_EVENT,
            (event) => {
                keyboardLift.set(
                    withTiming(0, {
                        duration: event.duration || KEYBOARD_MOVE_MILLISECONDS,
                        easing: KEYBOARD_EASING,
                    }),
                );
            },
        );
        return () => {
            showSubscription.remove();
            hideSubscription.remove();
            keyboardLift.set(0);
        };
    }, [mounted, keyboardLift]);

    const backdropStyle = useAnimatedStyle(() => ({
        opacity: progress.get(),
    }));
    const sheetStyle = useAnimatedStyle(() => ({
        transform: [
            {
                translateY:
                    (1 - progress.get()) * sheetHeight.get() -
                    progress.get() * keyboardLift.get(),
            },
        ],
    }));

    if (!mounted) return null;

    let body: ReactNode = children;
    if (deferContent) {
        body = ready ? (
            <Animated.View entering={CONTENT_IN} style={bodyStyle}>
                {children}
            </Animated.View>
        ) : (
            <View style={bodyStyle} />
        );
    }

    return (
        <Portal>
            <View
                style={styles.root}
                onLayout={(event) => {
                    const { height } = event.nativeEvent.layout;
                    containerHeight.current = height;
                    const keyboard = Keyboard.metrics();
                    if (keyboard) {
                        keyboardLift.set(
                            keyboardOverlap(height, keyboard.screenY),
                        );
                    }
                }}
            >
                <Animated.View style={[StyleSheet.absoluteFill, backdropStyle]}>
                    <Pressable
                        style={[StyleSheet.absoluteFill, styles.backdrop]}
                        onPress={onClose}
                        accessibilityLabel="Đóng"
                    />
                </Animated.View>
                <Animated.View
                    onLayout={(e) =>
                        sheetHeight.set(e.nativeEvent.layout.height)
                    }
                    style={[
                        styles.sheet,
                        { paddingBottom: insets.bottom + Spacing.three },
                        sheetStyle,
                    ]}
                >
                    <View style={styles.handle} />
                    <Text style={styles.title}>{title}</Text>
                    {body}
                </Animated.View>
            </View>
        </Portal>
    );
}

const styles = StyleSheet.create({
    root: { flex: 1, justifyContent: "flex-end" },
    backdrop: { backgroundColor: Colors.backdrop },
    sheet: {
        backgroundColor: Colors.surface,
        borderTopLeftRadius: 18,
        borderTopRightRadius: 18,
        paddingTop: 10,
        paddingHorizontal: Spacing.three,
    },
    handle: {
        alignSelf: "center",
        width: 36,
        height: 4,
        borderRadius: 2,
        backgroundColor: Colors.border,
        marginBottom: Spacing.three,
    },
    title: {
        fontSize: 14,
        fontWeight: "600",
        color: Colors.text,
        marginBottom: 10,
    },
});
