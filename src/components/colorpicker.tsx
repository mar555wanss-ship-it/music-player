import { useEffect, useRef, useState } from 'react';
import { Dimensions, GestureResponderEvent, Text, TextInput, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Tap } from './controls';
import { hex2hsv, hex2rgb, hsv2hex, rgb2hex } from '../theme/theme';

// منتقي ألوان بـ3 أوضاع: شبكة، طيف، وشرايط (RGB + Hex) — زي منتقي ألوان iOS
const W = Math.floor(Dimensions.get('window').width - 24 - 36);
const COLS = 12;
const HUES = [195, 215, 245, 280, 335, 5, 18, 33, 46, 58, 72, 105];
const LIGHT = [0.14, 0.22, 0.3, 0.38, 0.47, 0.57, 0.68, 0.79, 0.9];
const hsl2hex = (h: number, s: number, l: number) => {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return rgb2hex(f(0) * 255, f(8) * 255, f(4) * 255);
};
const GRID = [
  Array.from({ length: COLS }, (_, i) => { const v = 255 - (i * 255) / (COLS - 1); return rgb2hex(v, v, v); }),
  ...LIGHT.map((l) => HUES.map((h) => hsl2hex(h, 1, l))),
];

function Grid({ value, onChange }: { value: string; onChange: (h: string) => void }) {
  return (
    <View style={{ borderRadius: 12, overflow: 'hidden', width: W }}>
      {GRID.map((row, r) => (
        <View key={r} style={{ flexDirection: 'row' }}>
          {row.map((c) => (
            <Tap key={c} onPress={() => onChange(c)} accessibilityLabel={`Color ${c}`} style={{ width: W / COLS, height: W / COLS, backgroundColor: c, borderWidth: c.toLowerCase() === value.toLowerCase() ? 2 : 0, borderColor: '#fff' }} />
          ))}
        </View>
      ))}
    </View>
  );
}

function Spectrum({ value, onChange }: { value: string; onChange: (h: string) => void }) {
  const H = 220;
  const { h, s, v } = hex2hsv(value);
  const upd = (e: GestureResponderEvent) => {
    const x = Math.max(0, Math.min(e.nativeEvent.locationX, W)) / W;
    const y = Math.max(0, Math.min(e.nativeEvent.locationY, H)) / H;
    onChange(x < 0.5 ? hsv2hex(y * 360, x * 2, 1) : hsv2hex(y * 360, 1, 1 - (x - 0.5) * 2));
  };
  const tx = (v >= 0.999 ? s / 2 : 0.5 + (1 - v) / 2) * W;
  const ty = (h / 360) * H;
  return (
    <View
      style={{ width: W, height: H, borderRadius: 12, overflow: 'hidden' }}
      accessible
      accessibilityLabel="Color spectrum. Drag to choose a color"
      onStartShouldSetResponder={() => true}
      onResponderGrant={upd}
      onResponderMove={upd}>
      <Svg width={W} height={H} pointerEvents="none">
        <Defs>
          <LinearGradient id="hue" x1="0" y1="0" x2="0" y2="1">
            {['#f00', '#ff0', '#0f0', '#0ff', '#00f', '#f0f', '#f00'].map((c, i) => <Stop key={i} offset={String(i / 6)} stopColor={c} />)}
          </LinearGradient>
          <LinearGradient id="sv" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0" stopColor="#fff" stopOpacity="1" />
            <Stop offset="0.5" stopColor="#fff" stopOpacity="0" />
            <Stop offset="0.5" stopColor="#000" stopOpacity="0" />
            <Stop offset="1" stopColor="#000" stopOpacity="1" />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width={W} height={H} fill="url(#hue)" />
        <Rect x="0" y="0" width={W} height={H} fill="url(#sv)" />
      </Svg>
      <View pointerEvents="none" style={{ position: 'absolute', left: tx - 13, top: ty - 13, width: 26, height: 26, borderRadius: 13, borderWidth: 3, borderColor: '#fff', backgroundColor: value }} />
    </View>
  );
}

function Channel({ label, ch, rgb, onChange }: { label: string; ch: number; rgb: number[]; onChange: (v: number) => void }) {
  const w = useRef(1);
  const from = [...rgb], to = [...rgb];
  from[ch] = 0; to[ch] = 255;
  const set = (x: number) => onChange(Math.round(Math.max(0, Math.min(x / w.current, 1)) * 255));
  return (
    <View style={{ marginBottom: 6 }}>
      <Text style={{ color: '#a3a3ab', fontSize: 12, fontWeight: '600' }}>{label}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View
          style={{ flex: 1, height: 44, justifyContent: 'center' }}
          accessible accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={{ text: String(rgb[ch]) }}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) => onChange(Math.max(0, Math.min(255, rgb[ch] + (e.nativeEvent.actionName === 'increment' ? 8 : -8))))}
          onLayout={(e) => (w.current = e.nativeEvent.layout.width || 1)}
          onStartShouldSetResponder={() => true}
          onResponderGrant={(e) => set(e.nativeEvent.locationX)}
          onResponderMove={(e) => set(e.nativeEvent.locationX)}>
          <View pointerEvents="none" style={{ height: 28, borderRadius: 14, overflow: 'hidden' }}>
            <Svg width="100%" height="28">
              <Defs>
                <LinearGradient id={`c${ch}`} x1="0" y1="0" x2="1" y2="0">
                  <Stop offset="0" stopColor={rgb2hex(from[0], from[1], from[2])} />
                  <Stop offset="1" stopColor={rgb2hex(to[0], to[1], to[2])} />
                </LinearGradient>
              </Defs>
              <Rect x="0" y="0" width="100%" height="28" fill={`url(#c${ch})`} />
            </Svg>
          </View>
          <View pointerEvents="none" style={{ position: 'absolute', left: `${(rgb[ch] / 255) * 100}%`, marginLeft: -13, width: 26, height: 26, borderRadius: 13, borderWidth: 3, borderColor: '#fff', backgroundColor: rgb2hex(rgb[0], rgb[1], rgb[2]) }} />
        </View>
        <View style={{ width: 56, height: 40, borderRadius: 10, backgroundColor: '#1c1c1f', alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: '#fff', fontSize: 15, fontWeight: '600' }}>{rgb[ch]}</Text>
        </View>
      </View>
    </View>
  );
}

function Sliders({ value, onChange }: { value: string; onChange: (h: string) => void }) {
  const rgb = hex2rgb(value);
  const [t, setT] = useState(value.slice(1).toUpperCase());
  useEffect(() => setT(value.slice(1).toUpperCase()), [value]);
  const put = (ch: number) => (v: number) => { const n = [...rgb]; n[ch] = v; onChange(rgb2hex(n[0], n[1], n[2])); };
  return (
    <View>
      <Channel label="Red" ch={0} rgb={rgb} onChange={put(0)} />
      <Channel label="Green" ch={1} rgb={rgb} onChange={put(1)} />
      <Channel label="Blue" ch={2} rgb={rgb} onChange={put(2)} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 12, marginTop: 8 }}>
        <Text style={{ color: '#a3a3ab', fontSize: 14 }}>Hex color #</Text>
        <TextInput
          value={t}
          maxLength={6}
          autoCapitalize="characters"
          autoCorrect={false}
          accessibilityLabel="Hex color"
          onChangeText={(x) => {
            setT(x);
            if (/^[0-9a-fA-F]{6}$/.test(x)) onChange('#' + x.toLowerCase());
          }}
          style={{ width: 110, height: 44, borderRadius: 10, backgroundColor: '#1c1c1f', color: '#fff', fontSize: 16, fontWeight: '600', textAlign: 'center' }}
        />
      </View>
    </View>
  );
}

export function ColorPicker({ value, onChange, onReset }: { value: string; onChange: (h: string) => void; onReset: () => void }) {
  const [mode, setMode] = useState<'grid' | 'spectrum' | 'sliders'>('grid');
  return (
    <View style={{ paddingHorizontal: 18, paddingBottom: 16 }}>
      <View style={{ flexDirection: 'row', backgroundColor: '#1c1c1f', borderRadius: 10, padding: 2, marginBottom: 14 }}>
        {(['grid', 'spectrum', 'sliders'] as const).map((m) => (
          <Tap key={m} onPress={() => setMode(m)} accessibilityRole="tab" accessibilityState={{ selected: mode === m }}
            style={{ flex: 1, height: 40, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: mode === m ? '#3a3a40' : 'transparent' }}>
            <Text style={{ color: '#fff', fontSize: 14, fontWeight: '600' }}>{m === 'grid' ? 'Grid' : m === 'spectrum' ? 'Spectrum' : 'Sliders'}</Text>
          </Tap>
        ))}
      </View>
      {mode === 'grid' && <Grid value={value} onChange={onChange} />}
      {mode === 'spectrum' && <Spectrum value={value} onChange={onChange} />}
      {mode === 'sliders' && <Sliders value={value} onChange={onChange} />}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14 }}>
        <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: value, borderWidth: 2, borderColor: '#fff' }} />
        <Text style={{ flex: 1, color: '#fff', fontSize: 15, fontWeight: '600' }}>{value.toUpperCase()}</Text>
        <Tap onPress={onReset} style={{ height: 44, paddingHorizontal: 14, borderRadius: 22, borderWidth: 1, borderColor: '#3a3a40', justifyContent: 'center' }}>
          <Text style={{ color: '#fff', fontSize: 14, fontWeight: '600' }}>Reset to red</Text>
        </Tap>
      </View>
      <Text style={{ color: '#a3a3ab', fontSize: 13, paddingTop: 10 }}>Buttons adjust automatically so their text stays easy to read.</Text>
    </View>
  );
}
