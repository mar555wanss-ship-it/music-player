import { useEffect, useMemo, useState } from 'react';
import { Alert, FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';

type Song = { id: string; uri: string; name: string };

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const cleanName = (n: string) => n.replace(/\.[^/.]+$/, '');

export default function Index() {
  const [songs, setSongs] = useState<Song[]>([]);
  const [favs, setFavs] = useState<string[]>([]);
  const [tab, setTab] = useState<'tracks' | 'favs'>('tracks');
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [shuffle, setShuffle] = useState(false);
  const [currentId, setCurrentId] = useState<string | null>(null);

  const player = useAudioPlayer(null);
  const status = useAudioPlayerStatus(player);

  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true });
  }, []);

  const visible = useMemo(() => {
    const base = tab === 'favs' ? songs.filter((s) => favs.includes(s.id)) : songs;
    const q = query.trim().toLowerCase();
    return q ? base.filter((s) => s.name.toLowerCase().includes(q)) : base;
  }, [songs, favs, tab, query]);

  const current = songs.find((s) => s.id === currentId) ?? null;

  async function addSongs() {
    setMenuOpen(false);
    const r = await DocumentPicker.getDocumentAsync({ type: 'audio/*', multiple: true });
    if (r.canceled) return;
    const added = r.assets.map((a) => ({ id: a.uri, uri: a.uri, name: cleanName(a.name) }));
    setSongs((prev) => [...prev, ...added.filter((a) => !prev.some((p) => p.id === a.id))]);
  }

  function play(song: Song) {
    player.replace({ uri: song.uri });
    player.setPlaybackRate(speed);
    player.play();
    setCurrentId(song.id);
  }

  function step(dir: 1 | -1) {
    if (visible.length === 0) return;
    if (shuffle) {
      play(visible[Math.floor(Math.random() * visible.length)]);
      return;
    }
    const i = visible.findIndex((s) => s.id === currentId);
    const n = i === -1 ? 0 : (i + dir + visible.length) % visible.length;
    play(visible[n]);
  }

  function togglePlay() {
    if (!current) {
      if (visible.length > 0) play(visible[0]);
      return;
    }
    if (status.playing) player.pause();
    else player.play();
  }

  function playAll() {
    setShuffle(false);
    if (visible.length > 0) play(visible[0]);
  }

  function shufflePlay() {
    setShuffle(true);
    if (visible.length > 0) play(visible[Math.floor(Math.random() * visible.length)]);
  }

  function toggleFav(id: string) {
    setFavs((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function changeSpeed() {
    const n = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
    setSpeed(n);
    player.setPlaybackRate(n);
  }

  function toggleSearch() {
    setSearching((s) => !s);
    setQuery('');
  }

  // انتقال تلقائي للأغنية التالية لما الأغنية تخلص
  useEffect(() => {
    if (status.didJustFinish) step(1);
  }, [status.didJustFinish]);

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Music</Text>
        <View style={styles.headerIcons}>
          <Pressable onPress={toggleSearch} hitSlop={10}>
            <Ionicons name={searching ? 'close' : 'search'} size={24} color="#fff" />
          </Pressable>
          <Pressable onPress={() => setMenuOpen((o) => !o)} hitSlop={10}>
            <Ionicons name="ellipsis-vertical" size={24} color="#fff" />
          </Pressable>
        </View>
      </View>

      {menuOpen && (
        <View style={styles.menu}>
          <Pressable style={styles.menuItem} onPress={addSongs}>
            <Text style={styles.menuText}>Add songs</Text>
          </Pressable>
          <Pressable style={styles.menuItem} onPress={changeSpeed}>
            <Text style={styles.menuText}>Playback speed: {speed}x</Text>
          </Pressable>
          <Pressable
            style={styles.menuItem}
            onPress={() => {
              setMenuOpen(false);
              Alert.alert('Account', 'Sign-in will be added in a later version.');
            }}>
            <Text style={styles.menuText}>Account</Text>
          </Pressable>
        </View>
      )}

      {searching && (
        <TextInput
          style={styles.search}
          placeholder="Search tracks"
          placeholderTextColor="#888"
          value={query}
          onChangeText={setQuery}
          autoFocus
        />
      )}

      <View style={styles.tabs}>
        {(['favs', 'tracks'] as const).map((t) => (
          <Pressable key={t} onPress={() => setTab(t)} style={[styles.tab, tab === t && styles.tabActive]}>
            <Text style={[styles.tabText, tab === t && styles.tabTextActive]}>
              {t === 'favs' ? 'Favorites' : 'Tracks'}
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.listCard}>
        <View style={styles.actions}>
          <Pressable style={styles.actionBtn} onPress={shufflePlay}>
            <Text style={styles.actionText}>Shuffle Play</Text>
          </Pressable>
          <Pressable style={styles.actionBtn} onPress={playAll}>
            <Text style={styles.actionText}>Play All</Text>
          </Pressable>
        </View>

        <FlatList
          data={visible}
          keyExtractor={(item) => item.id}
          ListEmptyComponent={
            <Text style={styles.empty}>
              {tab === 'favs' ? 'No favorites yet. Tap the heart on a track.' : 'No tracks yet. Menu → Add songs.'}
            </Text>
          }
          renderItem={({ item }) => {
            const active = item.id === currentId;
            const fav = favs.includes(item.id);
            return (
              <Pressable style={styles.row} onPress={() => play(item)}>
                <View style={styles.art}>
                  <Ionicons name="musical-note" size={22} color="#fff" />
                </View>
                <Text style={[styles.songName, active && styles.activeText]} numberOfLines={1}>
                  {item.name}
                </Text>
                {active && status.playing && <Ionicons name="stats-chart" size={18} color="#ff2d3d" />}
                <Pressable onPress={() => toggleFav(item.id)} hitSlop={10} style={styles.heart}>
                  <Ionicons name={fav ? 'heart' : 'heart-outline'} size={22} color={fav ? '#ff2d3d' : '#888'} />
                </Pressable>
              </Pressable>
            );
          }}
        />
      </View>

      <View style={styles.mini}>
        <View style={styles.miniArt}>
          <Ionicons name="musical-note" size={20} color="#fff" />
        </View>
        <Text style={styles.miniName} numberOfLines={1}>
          {current ? current.name : 'Nothing playing'}
        </Text>
        <Pressable onPress={() => step(-1)} hitSlop={8}>
          <Ionicons name="play-skip-back" size={26} color="#fff" />
        </Pressable>
        <Pressable onPress={togglePlay} hitSlop={8}>
          <Ionicons name={status.playing ? 'pause' : 'play'} size={32} color="#fff" />
        </Pressable>
        <Pressable onPress={() => step(1)} hitSlop={8}>
          <Ionicons name="play-skip-forward" size={26} color="#fff" />
        </Pressable>
      </View>
    </View>
  );
}

const RED = '#ff2d3d';
const RED_DARK = '#c4121f';

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000', paddingTop: 56 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20 },
  title: { color: '#fff', fontSize: 26, fontWeight: '700' },
  headerIcons: { flexDirection: 'row', gap: 22 },
  menu: {
    position: 'absolute', top: 100, right: 16, zIndex: 10, backgroundColor: '#1a1a1a',
    borderRadius: 10, paddingVertical: 6, minWidth: 210, elevation: 8,
  },
  menuItem: { paddingVertical: 12, paddingHorizontal: 16 },
  menuText: { color: '#fff', fontSize: 16 },
  search: {
    backgroundColor: '#1a1a1a', color: '#fff', marginHorizontal: 16, marginTop: 12,
    paddingHorizontal: 14, paddingVertical: 10, borderRadius: 10, fontSize: 16,
  },
  tabs: { flexDirection: 'row', justifyContent: 'space-around', marginTop: 14 },
  tab: { paddingVertical: 10, paddingHorizontal: 18, borderBottomWidth: 3, borderBottomColor: 'transparent' },
  tabActive: { borderBottomColor: RED },
  tabText: { color: '#888', fontSize: 15, fontWeight: '600' },
  tabTextActive: { color: '#fff' },
  listCard: { flex: 1, backgroundColor: '#0d0d0d', margin: 12, borderRadius: 16, overflow: 'hidden' },
  actions: { flexDirection: 'row', justifyContent: 'center', gap: 12, paddingVertical: 12 },
  actionBtn: { borderWidth: 1, borderColor: RED, borderRadius: 18, paddingVertical: 7, paddingHorizontal: 18 },
  actionText: { color: '#fff', fontSize: 13, fontWeight: '600' },
  empty: { color: '#aaa', textAlign: 'center', marginTop: 40, paddingHorizontal: 20 },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 14, gap: 12 },
  art: { width: 46, height: 46, borderRadius: 8, backgroundColor: RED_DARK, alignItems: 'center', justifyContent: 'center' },
  songName: { flex: 1, color: '#fff', fontSize: 16 },
  activeText: { color: RED, fontWeight: '700' },
  heart: { paddingLeft: 4 },
  mini: {
    flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: '#141414',
    paddingHorizontal: 16, paddingTop: 12, paddingBottom: 30, borderTopWidth: 1, borderTopColor: '#2a2a2a',
  },
  miniArt: { width: 38, height: 38, borderRadius: 8, backgroundColor: RED_DARK, alignItems: 'center', justifyContent: 'center' },
  miniName: { flex: 1, color: '#fff', fontSize: 15 },
});