import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { BottomSheet } from "@/components/ui/bottom-sheet";
import { Button } from "@/components/ui/button";
import { PeriodNav } from "@/components/ui/period-nav";
import { PressableScale } from "@/components/ui/pressable-scale";
import { Colors, Spacing } from "@/constants/theme";
import { monthGrid, shiftMonth, yearMonthOf } from "@/lib/calendar";
import { formatMonthTitle, todayLocal } from "@/lib/dates";

const WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];

type Props = {
    visible: boolean;
    value: string;
    onSelect(date: string): void;
    onClose(): void;
};

function DayPicker({ visible, value, onSelect, onClose }: Readonly<Props>) {
    const [draft, setDraft] = useState(value);
    const [shown, setShown] = useState(() => yearMonthOf(value));
    // Each time it opens, start from the day being viewed.
    const [wasVisible, setWasVisible] = useState(visible);
    if (visible !== wasVisible) {
        setWasVisible(visible);
        if (visible) {
            setDraft(value);
            setShown(yearMonthOf(value));
        }
    }

    const today = todayLocal();
    const todayMonth = yearMonthOf(today);
    const atMaxMonth =
        shown.year > todayMonth.year ||
        (shown.year === todayMonth.year && shown.month >= todayMonth.month);

    return (
        <BottomSheet visible={visible} onClose={onClose} title="Chọn ngày">
            <PeriodNav
                spread
                style={styles.header}
                titleStyle={styles.headerTitle}
                title={formatMonthTitle(shown.year, shown.month)}
                onPrev={() => setShown((month) => shiftMonth(month, -1))}
                onNext={() => setShown((month) => shiftMonth(month, 1))}
                nextDisabled={atMaxMonth}
                prevLabel="Tháng trước"
                nextLabel="Tháng sau"
            />
            <View style={styles.row}>
                {WEEKDAYS.map((weekday) => (
                    <Text key={weekday} style={styles.weekday}>
                        {weekday}
                    </Text>
                ))}
            </View>
            {monthGrid(shown.year, shown.month).map((week) => (
                <View key={week[0].date} style={styles.row}>
                    {week.map(({ date, inMonth }) =>
                        inMonth ? (
                            <DayCell
                                key={date}
                                day={date}
                                selected={date === draft}
                                isToday={date === today}
                                disabled={date > today}
                                onPress={setDraft}
                            />
                        ) : (
                            <View key={date} style={styles.cell} />
                        ),
                    )}
                </View>
            ))}
            <Button
                label="Xong"
                onPress={() => onSelect(draft)}
                style={styles.done}
            />
        </BottomSheet>
    );
}

type CellProps = {
    day: string;
    selected: boolean;
    isToday: boolean;
    disabled: boolean;
    onPress(day: string): void;
};

function DayCell({
    day,
    selected,
    isToday,
    disabled,
    onPress,
}: Readonly<CellProps>) {
    const [year, month, dayOfMonth] = day.split("-");
    return (
        <PressableScale
            onPress={() => onPress(day)}
            disabled={disabled}
            accessibilityRole="button"
            accessibilityLabel={`Ngày ${dayOfMonth}/${month}/${year}`}
            accessibilityState={{ selected, disabled }}
            scaleTo={0.9}
            style={styles.cell}
        >
            <View style={[styles.circle, selected && styles.circleSelected]}>
                <Text
                    style={[
                        styles.day,
                        isToday && styles.dayToday,
                        disabled && styles.dayDisabled,
                        selected && styles.daySelected,
                    ]}
                >
                    {Number(dayOfMonth)}
                </Text>
                {isToday && (
                    <View
                        style={[
                            styles.todayDot,
                            selected && styles.todayDotSelected,
                        ]}
                    />
                )}
            </View>
        </PressableScale>
    );
}

export function useDatePicker(date: string, onChange: (date: string) => void) {
    const [visible, setVisible] = useState(false);

    const sheet = (
        <DayPicker
            visible={visible}
            value={date}
            onSelect={(picked) => {
                setVisible(false);
                if (picked !== date) onChange(picked);
            }}
            onClose={() => setVisible(false)}
        />
    );

    return { open: () => setVisible(true), sheet };
}

const CIRCLE = 38;

const styles = StyleSheet.create({
    header: { paddingHorizontal: Spacing.two, marginBottom: Spacing.three },
    headerTitle: { fontSize: 16 },
    row: { flexDirection: "row" },
    weekday: {
        flex: 1,
        textAlign: "center",
        fontSize: 12,
        color: Colors.textMuted,
        paddingBottom: Spacing.two,
    },
    cell: {
        flex: 1,
        height: 44,
        alignItems: "center",
        justifyContent: "center",
    },
    circle: {
        width: CIRCLE,
        height: CIRCLE,
        borderRadius: CIRCLE / 2,
        alignItems: "center",
        justifyContent: "center",
    },
    circleSelected: { backgroundColor: Colors.primary },
    day: { fontSize: 15, color: Colors.text },
    dayToday: { fontWeight: "700" },
    dayDisabled: { color: Colors.border },
    daySelected: { color: Colors.onPrimary, fontWeight: "600" },
    todayDot: {
        position: "absolute",
        bottom: 4,
        width: 4,
        height: 4,
        borderRadius: 2,
        backgroundColor: Colors.text,
    },
    todayDotSelected: { backgroundColor: Colors.onPrimary },
    done: { marginTop: Spacing.three },
});
