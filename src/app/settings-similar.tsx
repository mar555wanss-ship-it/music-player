import { useMemo } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { File } from 'expo-file-system';
import { Song, getDir, useApp } from '../store/app';
import { Tap } from '../components/controls';
import { findSimilar, groupKey } from '../utils/similar';
import { PageHeader, ToastBar, p } from '../components/page';

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export default function Similar() {
  const app = useApp();
  const T = app.theme;
  const groups = useMemo(() => findSimilar(app.songs, app.keepBoth), [app.songs, app.keepBoth]);
  const info = (x: Song) => {
    const parts = [x.artist];
    if (x.dur) parts.push(fmt(x.dur));
    try { parts.push(`${((new File(getDir(), x.file).size ?? 0) / 1048576).toFixed(1)} MB`); } catch {}
    return parts.join(', ');
  };
  return (
    <View style={{ flex: 1, backgroundColor: T.base }}>
      <PageHeader title="Similar songs" />
      <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
        {groups.length ? (
          <>
            <Text style={[p.sub, { paddingHorizontal: 30, paddingBottom: 12 }]}>These songs look the same. Remove one, or keep both.</Text>
            {groups.map((g) => (
              <View key={groupKey(g)} style={[p.group, { backgroundColor: T.panel, marginBottom: 12 }]}>
                {g.map((x, i) => (
                  <View key={x.id} style={[p.row, i === 0 && { borderTopWidth: 0 }]}>
                    <View style={[p.tile, { backgroundColor: T.tints[0] }]}><Text style={p.tileT}>{[...x.name.trim()][0]?.toUpperCase() ?? '♪'}</Text></View>
                    <View style={{ flex: 1 }}>
                      <Text style={p.name} numberOfLines={1}>{x.name}</Text>
                      <Text style={p.sub} numberOfLines={1}>{info(x)}</Text>
                    </View>
                    <Tap style={p.ghost} onPress={() => app.removeSong(x)} accessibilityLabel={`Remove ${x.name}`}><Text style={[p.name, { fontSize: 14, color: '#ff8a94' }]}>Remove</Text></Tap>
                  </View>
                ))}
                <View style={[p.row, { justifyContent: 'center' }]}>
                  <Tap style={{ height: 44, justifyContent: 'center' }} onPress={() => app.setKeepBoth([...app.keepBoth, groupKey(g)])}>
                    <Text style={[p.name, { color: T.text }]}>Keep both</Text>
                  </Tap>
                </View>
              </View>
            ))}
          </>
        ) : (
          <View style={{ alignItems: 'center', paddingTop: 80, paddingHorizontal: 32, gap: 8 }}>
            <Text style={[p.name, { fontSize: 20 }]}>No similar songs found</Text>
            <Text style={[p.sub, { textAlign: 'center' }]}>Songs with the same name show up here, so you can remove the extra copy.</Text>
          </View>
        )}
      </ScrollView>
      <ToastBar />
    </View>
  );
}
