import { useMemo } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useApp } from '../lib/app';
import { Tap, Toggle } from '../lib/ui';
import { findSimilar } from '../lib/similar';
import { Group, Label, PageHeader, p } from '../lib/page';

export default function Advanced() {
  const app = useApp();
  const router = useRouter();
  const T = app.theme;
  const pairs = useMemo(() => findSimilar(app.songs, app.keepBoth).length, [app.songs, app.keepBoth]);
  const toggle = (label: string, desc: string, value: boolean, onChange: (v: boolean) => void) => (
    <View style={[p.row, { borderTopWidth: 0 }]}>
      <View style={{ flex: 1 }}>
        <Text style={p.name}>{label}</Text>
        <Text style={p.sub}>{desc}</Text>
      </View>
      <Toggle value={value} onChange={onChange} label={label} color={T.fill} />
    </View>
  );
  return (
    <View style={{ flex: 1, backgroundColor: T.base }}>
      <PageHeader title="Advanced settings" />
      <ScrollView contentContainerStyle={{ paddingBottom: 48 }}>
        <Label>Feedback</Label>
        <Group>{toggle('Vibration', 'Vibrate when you tap buttons', app.haptics, app.setHaptics)}</Group>
        <Label>Lists</Label>
        <Group>{toggle('Show song duration', 'Show the length of each song in lists', app.showDur, app.setShowDur)}</Group>
        <Label>App icon</Label>
        <Group>{toggle('Match app icon to color', 'The icon changes to the closest color. iOS shows its own message each time.', app.iconSync, app.setIconSync)}</Group>
        <Label>Library</Label>
        <Group>
          <Tap style={[p.row, { borderTopWidth: 0 }]} onPress={() => router.push('/settings-similar' as any)} accessibilityRole="button">
            <Text style={[p.name, { flex: 1 }]}>Find similar songs</Text>
            <Text style={p.val}>{pairs ? `${pairs} found` : 'None found'}</Text>
            <Ionicons name="chevron-forward" size={20} color="#a3a3ab" />
          </Tap>
        </Group>
        <Text style={[p.sub, { paddingHorizontal: 30, paddingTop: 10 }]}>Finds songs that look the same, so you can remove one of them.</Text>
      </ScrollView>
    </View>
  );
}
