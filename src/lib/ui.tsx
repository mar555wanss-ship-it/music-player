import * as Haptics from "expo-haptics";
import { useRef } from "react";
import {
  GestureResponderEvent,
  Pressable,
  PressableProps,
  View,
} from "react-native";
import Svg, {
  Circle,
  Defs,
  Path,
  RadialGradient,
  Stop,
} from "react-native-svg";
import { hsv2hex } from "./theme";

// الاهتزاز: بيتشغل ويتقفل من الإعدادات المتقدمة
export const hap = { on: true };
export const buzz = () => {
  if (hap.on) Haptics.selectionAsync().catch(() => {});
};

export function Tap(props: PressableProps) {
  return (
    <Pressable
      {...props}
      onPress={(e) => {
        buzz();
        props.onPress?.(e);
      }}
    />
  );
}

export function Slider({
  value,
  min,
  max,
  onChange,
  color,
  label,
  format,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  color: string;
  label: string;
  format: (v: number) => string;
}) {
  const w = useRef(1);
  const set = (x: number) =>
    onChange(min + Math.max(0, Math.min(x / w.current, 1)) * (max - min));
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <View
      style={{ height: 44, justifyContent: "center" }}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: format(value) }}
      accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
      onAccessibilityAction={(e) => {
        const st = (max - min) / 20;
        onChange(
          Math.max(
            min,
            Math.min(
              max,
              value + (e.nativeEvent.actionName === "increment" ? st : -st),
            ),
          ),
        );
      }}
      onLayout={(e) => (w.current = e.nativeEvent.layout.width || 1)}
      onStartShouldSetResponder={() => true}
      onResponderGrant={(e) => set(e.nativeEvent.locationX)}
      onResponderMove={(e) => set(e.nativeEvent.locationX)}
    >
      <View
        pointerEvents="none"
        style={{ height: 5, borderRadius: 3, backgroundColor: "#2e2e33" }}
      >
        <View
          style={{
            width: `${pct}%`,
            height: 5,
            borderRadius: 3,
            backgroundColor: color,
          }}
        />
      </View>
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          left: `${pct}%`,
          marginLeft: -12,
          width: 24,
          height: 24,
          borderRadius: 12,
          backgroundColor: "#fff",
        }}
      />
    </View>
  );
}

export function Toggle({
  value,
  onChange,
  label,
  color,
}: {
  value: boolean;
  onChange: (v: boolean) => void;
  label: string;
  color: string;
}) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={label}
      onPress={() => {
        buzz();
        onChange(!value);
      }}
      style={{
        width: 60,
        height: 44,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <View
        style={{
          width: 51,
          height: 31,
          borderRadius: 16,
          backgroundColor: value ? color : "#3a3a40",
        }}
      >
        <View
          style={{
            position: "absolute",
            top: 2,
            left: value ? 22 : 2,
            width: 27,
            height: 27,
            borderRadius: 14,
            backgroundColor: "#fff",
          }}
        />
      </View>
    </Pressable>
  );
}

// دايرة الألوان: الزاوية = درجة اللون، والمسافة من النص = التشبّع
const WS = 224,
  C = WS / 2,
  SAT_R = 0.68;
const pt = (deg: number, r = C) => {
  const a = ((deg - 90) * Math.PI) / 180;
  return [C + r * Math.cos(a), C + r * Math.sin(a)];
};
const WEDGES = Array.from({ length: 72 }, (_, i) => {
  const [x0, y0] = pt(i * 5),
    [x1, y1] = pt(i * 5 + 5.8);
  return {
    d: `M${C} ${C}L${x0} ${y0}A${C} ${C} 0 0 1 ${x1} ${y1}Z`,
    c: hsv2hex(i * 5, 1, 1),
  };
});
export function ColorWheel({
  hue,
  sat,
  onChange,
}: {
  hue: number;
  sat: number;
  onChange: (h: number, s: number) => void;
}) {
  const upd = (e: GestureResponderEvent) => {
    const dx = e.nativeEvent.locationX - C,
      dy = e.nativeEvent.locationY - C;
    onChange(
      ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360,
      Math.min(Math.hypot(dx, dy) / (C * SAT_R), 1),
    );
  };
  const [tx, ty] = pt(hue, sat * C * SAT_R);
  return (
    <View
      style={{ width: WS, height: WS, alignSelf: "center" }}
      accessible
      accessibilityLabel="Color wheel. Drag to choose a color"
      onStartShouldSetResponder={() => true}
      onResponderGrant={upd}
      onResponderMove={upd}
    >
      <Svg width={WS} height={WS} pointerEvents="none">
        <Defs>
          <RadialGradient id="w" cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#fff" stopOpacity="1" />
            <Stop offset={String(SAT_R)} stopColor="#fff" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        {WEDGES.map((w, i) => (
          <Path key={i} d={w.d} fill={w.c} />
        ))}
        <Circle cx={C} cy={C} r={C} fill="url(#w)" />
      </Svg>
      <View
        pointerEvents="none"
        style={{
          position: "absolute",
          left: tx - 14,
          top: ty - 14,
          width: 28,
          height: 28,
          borderRadius: 14,
          borderWidth: 3,
          borderColor: "#fff",
        }}
      />
    </View>
  );
}
