import { useEffect, useRef } from "react";
import {
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
    type ScrollViewInstance,
} from "react-native";
import Animated, {
    Easing,
    useAnimatedProps,
    useSharedValue,
    withTiming,
    type SharedValue,
} from "react-native-reanimated";
import Svg, { Circle, Line, Path } from "react-native-svg";

import { ChartColors, Colors, Spacing } from "@/constants/theme";
import { formatCompactVND } from "@/lib/money";
import { niceTicks, type MonthTotal } from "@/lib/report";

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const COLUMN = 40;
const BAR = 22;
const PLOT_HEIGHT = 160;
// Room above the top gridline so its label isn't cut off.
const TOP = 8;
const BASELINE = TOP + PLOT_HEIGHT;
const SVG_HEIGHT = BASELINE + 1;
const RADIUS = 4;
const DOT = 4;
const DOT_SELECTED = 5.5;
const ENTER = { duration: 850, easing: Easing.out(Easing.cubic) };

const BAR_COLOR = ChartColors.series[0];
const LINE_COLOR = ChartColors.series[1];

type Props = {
    months: MonthTotal[];
    trend: number[];
    selected: number;
    onSelect(index: number): void;
    drawKey: string;
};

function barPath(x: number, height: number): string {
    "worklet";
    if (height <= 0) return `M${x} ${BASELINE}Z`;
    const corner = Math.min(RADIUS, height, BAR / 2);
    const top = BASELINE - height;
    return (
        `M${x} ${BASELINE}V${top + corner}Q${x} ${top} ${x + corner} ${top}` +
        `H${x + BAR - corner}Q${x + BAR} ${top} ${x + BAR} ${top + corner}` +
        `V${BASELINE}Z`
    );
}

function monthKey(month: MonthTotal): string {
    return `${month.year}-${month.month}`;
}

export function MonthColumns({
    months,
    trend,
    selected,
    onSelect,
    drawKey,
}: Readonly<Props>) {
    const scrollRef = useRef<ScrollViewInstance>(null);
    const progress = useSharedValue(0);

    useEffect(() => {
        progress.set(0);
        progress.set(withTiming(1, ENTER));
    }, [drawKey, progress]);

    const max = Math.max(
        ...months.map((monthTotal) => monthTotal.total),
        ...trend,
        0,
    );
    const ticks = niceTicks(max);
    const top = ticks.at(-1) ?? 1;
    const y = (value: number) => BASELINE - (value / top) * PLOT_HEIGHT;
    const width = months.length * COLUMN;
    const centerX = (index: number) => index * COLUMN + COLUMN / 2;
    const trendPath = trend
        .map(
            (value, index) =>
                `${index === 0 ? "M" : "L"}${centerX(index)} ${y(value)}`,
        )
        .join("");

    return (
        <View>
            <View style={styles.legend}>
                <View style={styles.legendItem}>
                    <View style={styles.legendBar} />
                    <Text style={styles.legendText}>Mỗi tháng</Text>
                </View>
                <View style={styles.legendItem}>
                    <View style={styles.legendLine}>
                        <View style={styles.legendDot} />
                    </View>
                    <Text style={styles.legendText}>TB 3 tháng</Text>
                </View>
            </View>

            <View style={styles.chart}>
                <View style={styles.axis}>
                    {ticks.map((tick) => (
                        <Text
                            key={tick}
                            style={[styles.tick, { top: y(tick) - 7 }]}
                            numberOfLines={1}
                        >
                            {tick === 0 ? "0" : formatCompactVND(tick)}
                        </Text>
                    ))}
                </View>

                <ScrollView
                    ref={scrollRef}
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    onContentSizeChange={() =>
                        scrollRef.current?.scrollToEnd({ animated: false })
                    }
                >
                    <View>
                        <Svg width={width} height={SVG_HEIGHT}>
                            {ticks.map((tick) => (
                                <Line
                                    key={tick}
                                    x1={0}
                                    x2={width}
                                    y1={y(tick)}
                                    y2={y(tick)}
                                    stroke={
                                        tick === 0
                                            ? Colors.textMuted
                                            : Colors.border
                                    }
                                    strokeWidth={1}
                                />
                            ))}
                            {months.map((month, index) => (
                                <Bar
                                    key={monthKey(month)}
                                    x={centerX(index) - BAR / 2}
                                    height={(month.total / top) * PLOT_HEIGHT}
                                    hasValue={month.total > 0}
                                    dimmed={index !== selected}
                                    progress={progress}
                                />
                            ))}
                            <TrendLine d={trendPath} progress={progress} />
                            {months.map((month, index) => (
                                <Dot
                                    key={monthKey(month)}
                                    cx={centerX(index)}
                                    cy={y(trend[index] ?? 0)}
                                    selected={index === selected}
                                    progress={progress}
                                />
                            ))}
                        </Svg>

                        <View style={styles.labels}>
                            {months.map((month, index) => (
                                <View
                                    key={monthKey(month)}
                                    style={styles.label}
                                >
                                    <Text
                                        style={[
                                            styles.month,
                                            index === selected &&
                                                styles.monthSelected,
                                        ]}
                                    >
                                        T{month.month}
                                    </Text>
                                    <Text style={styles.year}>
                                        {index === 0 || month.month === 1
                                            ? month.year
                                            : " "}
                                    </Text>
                                </View>
                            ))}
                        </View>

                        {/* Tap targets: the whole column, not just the bar. */}
                        <View style={styles.hits}>
                            {months.map((month, index) => (
                                <Pressable
                                    key={monthKey(month)}
                                    onPress={() => onSelect(index)}
                                    accessibilityRole="button"
                                    accessibilityState={{
                                        selected: index === selected,
                                    }}
                                    accessibilityLabel={`Tháng ${month.month}/${month.year}`}
                                    style={styles.hit}
                                />
                            ))}
                        </View>
                    </View>
                </ScrollView>
            </View>
        </View>
    );
}

function Bar({
    x,
    height,
    hasValue,
    dimmed,
    progress,
}: Readonly<{
    x: number;
    height: number;
    hasValue: boolean;
    dimmed: boolean;
    progress: SharedValue<number>;
}>) {
    const target = hasValue ? Math.max(height, 3) : 0;
    const animatedProps = useAnimatedProps(() => {
        const grow = Math.min(progress.get() / 0.6, 1);
        return { d: barPath(x, target * grow) };
    });
    return (
        <AnimatedPath
            fill={BAR_COLOR}
            fillOpacity={dimmed ? 0.45 : 1}
            animatedProps={animatedProps}
        />
    );
}

function TrendLine({
    d,
    progress,
}: Readonly<{
    d: string;
    progress: SharedValue<number>;
}>) {
    const animatedProps = useAnimatedProps(() => ({
        strokeOpacity: Math.max(0, (progress.get() - 0.5) / 0.5),
    }));
    return (
        <AnimatedPath
            d={d}
            fill="none"
            stroke={LINE_COLOR}
            strokeWidth={2}
            strokeLinejoin="round"
            animatedProps={animatedProps}
        />
    );
}

function Dot({
    cx,
    cy,
    selected,
    progress,
}: Readonly<{
    cx: number;
    cy: number;
    selected: boolean;
    progress: SharedValue<number>;
}>) {
    const animatedProps = useAnimatedProps(() => ({
        opacity: Math.max(0, (progress.get() - 0.5) / 0.5),
    }));
    return (
        <AnimatedCircle
            cx={cx}
            cy={cy}
            r={selected ? DOT_SELECTED : DOT}
            fill={LINE_COLOR}
            stroke={Colors.surface}
            strokeWidth={2}
            animatedProps={animatedProps}
        />
    );
}

const styles = StyleSheet.create({
    legend: {
        flexDirection: "row",
        gap: Spacing.three,
        marginBottom: Spacing.two,
    },
    legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
    legendBar: {
        width: 10,
        height: 10,
        borderRadius: 2,
        backgroundColor: BAR_COLOR,
    },
    legendLine: {
        width: 18,
        height: 2,
        backgroundColor: LINE_COLOR,
        alignItems: "center",
        justifyContent: "center",
    },
    legendDot: {
        width: 8,
        height: 8,
        borderRadius: 4,
        backgroundColor: LINE_COLOR,
    },
    legendText: { fontSize: 12, color: Colors.textSecondary },
    chart: { flexDirection: "row" },
    axis: { width: 40, height: SVG_HEIGHT },
    tick: {
        position: "absolute",
        right: Spacing.one + 2,
        fontSize: 10,
        color: Colors.textMuted,
    },
    labels: { flexDirection: "row" },
    label: { width: COLUMN, alignItems: "center" },
    month: { marginTop: Spacing.one, fontSize: 11, color: Colors.textMuted },
    monthSelected: { fontWeight: "600", color: Colors.text },
    year: { fontSize: 10, color: Colors.textMuted },
    hits: {
        position: "absolute",
        top: 0,
        bottom: 0,
        left: 0,
        flexDirection: "row",
    },
    hit: { width: COLUMN, height: "100%" },
});
