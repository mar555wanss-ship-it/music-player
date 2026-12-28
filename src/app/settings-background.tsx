import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useApp } from '../store/app';
import { BgLayers } from '../components/backdrop';
import { Slider, Tap, Toggle } from '../components/controls';
import { Group, Label, PageHeader, p } from '../components/page';

export default function Background() {
  const app = useApp();
  const T = app.theme;
  const bg = app.bg;
  const [blur, setBlur] = useState(bg?.blur ?? 40);
  const [bright, setBright] = useState(bg?.bright ?? 60);
  useEffect(() => { if (bg) { setBlur(bg.blur); setBright(bg.bright); } }, [bg?.file]);
  const off = { opacity: bg ? 1 : 0.45 } as const;
  return (
    <View style={{ flex: 1, backgroundColor: T.base }}>
      <PageHeader title="Background image" />
      <ScrollView contentContainerStyle={{ paddingBottom: 48 }}>
        <View style={{ height: 190, borderRadius: 18, marginHorizontal: 12, marginTop: 4, overflow: 'hidden', backgroundColor: '#161618' }}>
          {bg ? (
            <>
              <BgLayers bg={bg} accent={app.accent} scrim={0.35} />
              {[34, 96].map((top, i) => (
                <View key={top} style={{ position: 'absolute', left: 16, right: 16, top, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <View style={{ width: 44, height: 44, borderRadius: 10, backgroundColor: 'rgba(255,255,255,0.18)' }} />
                  <View style={{ height: 12, width: i ? '40%' : '55%', borderRadius: 6, backgroundColor: 'rgba(255,255,255,0.3)' }} />
                </View>
              ))}
            </>
          ) : (
            <View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }]}>
              <Text style={p.val}>No image yet</Text>
            </View>
          )}
        </View>
        <Text style={[p.sub, { paddingHorizontal: 30, paddingTop: 10, paddingBottom: 8 }]}>The image appears inside the song list, and stays in place when you scroll.</Text>
        <Group>
          <View style={[p.row, { borderTopWidth: 0, gap: 10 }]}>
            <Tap style={[p.ghost, { flex: 1 }]} onPress={app.chooseBackground}><Text style={p.name}>{bg ? 'Change image' : 'Choose image'}</Text></Tap>
            <Tap style={[p.ghost, { flex: 1 }, off]} disabled={!bg} onPress={app.removeBackground}><Text style={p.name}>Remove image</Text></Tap>
          </View>
        </Group>
        <Label>Look</Label>
        <Group>
          <View style={[p.pad, off]} pointerEvents={bg ? 'auto' : 'none'}>
            <View style={p.split}><Text style={p.name}>Blur</Text><Text style={p.val}>{Math.round(blur)}%</Text></View>
            <Slider value={blur} min={0} max={100} color={T.accent} label="Blur" format={(v) => `${Math.round(v)}%`} onChange={(v) => setBlur(Math.round(v))} onDone={(v) => app.setBgOpts({ blur: Math.round(v) })} />
          </View>
          <View style={[p.pad, off, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: '#26262b' }]} pointerEvents={bg ? 'auto' : 'none'}>
            <View style={p.split}><Text style={p.name}>Brightness</Text><Text style={p.val}>{Math.round(bright)}%</Text></View>
            <Slider value={bright} min={20} max={100} color={T.accent} label="Brightness" format={(v) => `${Math.round(v)}%`} onChange={(v) => setBright(Math.round(v))} onDone={(v) => app.setBgOpts({ bright: Math.round(v) })} />
          </View>
          <View style={[p.row, off]} pointerEvents={bg ? 'auto' : 'none'}>
            <View style={{ flex: 1 }}>
              <Text style={p.name}>Match app colors</Text>
              <Text style={p.sub}>Tints the image with your app color</Text>
            </View>
            <Toggle value={!!bg?.match} onChange={(v) => app.setBgOpts({ match: v })} label="Match app colors" color={T.fill} />
          </View>
        </Group>
      </ScrollView>
    </View>
  );
}
