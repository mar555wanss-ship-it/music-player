import { useRef } from 'react';
import { Pressable, PressableProps, View } from 'react-native';
import * as Haptics from 'expo-haptics';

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

export function Slider({ value, min, max, onChange, onDone, color, label, format }: {
  value: number; min: number; max: number; onChange: (v: number) => void; onDone?: (v: number) => void; color: string; label: string; format: (v: number) => string;
}) {
  const w = useRef(1);
  const last = useRef(value);
  const set = (x: number) => {
    const v = min + Math.max(0, Math.min(x / w.current, 1)) * (max - min);
    last.current = v;
    onChange(v);
  };
  const pct = ((value - min) / (max - min)) * 100;
  return (
    <View
      style={{ height: 44, justifyContent: 'center' }}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={label}
      accessibilityValue={{ text: format(value) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(e) => {
        const st = (max - min) / 20;
        onChange(Math.max(min, Math.min(max, value + (e.nativeEvent.actionName === 'increment' ? st : -st))));
      }}
      onLayout={(e) => (w.current = e.nativeEvent.layout.width || 1)}
      onStartShouldSetResponder={() => true}
      onResponderGrant={(e) => set(e.nativeEvent.locationX)}
      onResponderMove={(e) => set(e.nativeEvent.locationX)}
      onResponderRelease={() => onDone?.(last.current)}>
      <View pointerEvents="none" style={{ height: 5, borderRadius: 3, backgroundColor: '#2e2e33' }}>
        <View style={{ width: `${pct}%`, height: 5, borderRadius: 3, backgroundColor: color }} />
      </View>
      <View pointerEvents="none" style={{ position: 'absolute', left: `${pct}%`, marginLeft: -12, width: 24, height: 24, borderRadius: 12, backgroundColor: '#fff' }} />
    </View>
  );
}

export function Toggle({ value, onChange, label, color }: { value: boolean; onChange: (v: boolean) => void; label: string; color: string }) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={label}
      onPress={() => {
        buzz();
        onChange(!value);
      }}
      style={{ width: 60, height: 44, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 51, height: 31, borderRadius: 16, backgroundColor: value ? color : '#3a3a40' }}>
        <View style={{ position: 'absolute', top: 2, left: value ? 22 : 2, width: 27, height: 27, borderRadius: 14, backgroundColor: '#fff' }} />
      </View>
    </Pressable>
  );
}
