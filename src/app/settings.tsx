import { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import Constants from 'expo-constants';
import { useApp } from '../store/app';
import { Slider, Tap } from '../components/controls';
import { ColorPicker } from '../components/colorpicker';
import { Group, Label, PageHeader, p } from '../components/page';

export default function Settings() {
  const app = useApp();
  const router = useRouter();
  const T = app.theme;
  const [open, setOpen] = useState(false);
  const storage = useMemo(() => app.storageBytes(), [app.songs]);
  const cfg: any = Constants.expoConfig ?? {};
  const info = (label: string, value: string) => (
    <View key={label} style={p.row}>
      <Text style={[p.name, { flex: 1 }]}>{label}</Text>
      <Text style={p.val}>{value}</Text>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: T.base }}>
      <PageHeader title="Settings" />
      <ScrollView contentContainerStyle={{ paddingBottom: 48 }}>
        <Label>Playback</Label>
        <Group>
          <View style={p.pad}>
            <View style={p.split}><Text style={p.name}>Playback speed</Text><Text style={p.val}>{app.speed.toFixed(2).replace(/0$/, '')}x</Text></View>
            <Slider value={app.speed} min={0.5} max={2} color={T.accent} label="Playback speed" format={(v) => `${v.toFixed(2)}x`} onChange={(v) => app.chooseSpeed(Math.round(v * 20) / 20)} />
            <View style={p.ticks}>{['0.5x', '1x', '1.5x', '2x'].map((t) => <Text key={t} style={p.tick}>{t}</Text>)}</View>
          </View>
        </Group>

        <Label>Sound</Label>
        <Group>
          <View style={p.pad}>
            <View style={p.split}><Text style={p.name}>Volume</Text><Text style={p.val}>{Math.round(app.volume * 100)}%</Text></View>
            <Slider value={app.volume} min={0} max={1} color={T.accent} label="Volume" format={(v) => `${Math.round(v * 100)}%`} onChange={(v) => app.chooseVolume(Math.round(v * 100) / 100)} />
          </View>
        </Group>

        <Label>Appearance</Label>
        <Group>
          <Tap style={[p.row, { borderTopWidth: 0 }]} onPress={() => setOpen(!open)} accessibilityRole="button" accessibilityState={{ expanded: open }} accessibilityLabel="Choose app color">
            <Text style={[p.name, { flex: 1 }]}>Choose app color</Text>
            <View style={[p.dot, { backgroundColor: app.accent }]} />
            <Ionicons name={open ? 'chevron-down' : 'chevron-forward'} size={20} color="#a3a3ab" />
          </Tap>
          {open && <ColorPicker value={app.accent} onChange={app.setAccent} onReset={() => app.setAccent('#ff2d3d')} />}
          <Tap style={p.row} onPress={() => router.push('/settings-background' as any)} accessibilityRole="button">
            <Text style={[p.name, { flex: 1 }]}>Background image</Text>
            <Text style={p.val}>{app.bg ? 'On' : 'Off'}</Text>
            <Ionicons name="chevron-forward" size={20} color="#a3a3ab" />
          </Tap>
        </Group>

        <Label>More</Label>
        <Group>
          <Tap style={[p.row, { borderTopWidth: 0 }]} onPress={() => router.push('/settings-advanced' as any)} accessibilityRole="button">
            <Text style={[p.name, { flex: 1 }]}>Advanced settings</Text>
            <Ionicons name="chevron-forward" size={20} color="#a3a3ab" />
          </Tap>
        </Group>

        <Label>About</Label>
        <Group>
          {[
            info('App name', cfg.name ?? 'Music'),
            info('Version', cfg.version ?? '1.0.0'),
            info('Songs in library', `${app.songs.length} ${app.songs.length === 1 ? 'song' : 'songs'}`),
            info('Storage used', storage > 1048576 ? `${(storage / 1048576).toFixed(0)} MB` : `${(storage / 1024).toFixed(0)} KB`),
          ]}
        </Group>
      </ScrollView>
    </View>
  );
}
