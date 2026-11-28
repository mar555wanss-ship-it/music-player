import { Ionicons } from "@expo/vector-icons";
import {
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
} from "expo-audio";
import * as DocumentPicker from "expo-document-picker";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Animated,
  Dimensions,
  FlatList,
  Modal,
  Pressable,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

// expo-media-control بيشتغل في النسخة المثبتة (IPA) بس، مش في Expo Go
let MC: any = null;
try {
  MC = require("expo-media-control");
} catch {}

type Song = { id: string; uri: string; name: string; artist: string };
type Playlist = { id: string; name: string; songIds: string[] };
type Tab = "favs" | "playlists" | "tracks" | "artists";
type Group = { kind: "playlist" | "artist"; key: string } | null;
type Sheet = {
  kind: "add" | "sound" | "settings" | "options" | "addto";
  song?: Song;
} | null;
type IconName = keyof typeof Ionicons.glyphMap;

const RED = "#ff2d3d";
const RED_DARK = "#c4121f";
const SPEEDS = [0.75, 1, 1.25, 1.5, 2];
const VOLUMES = [0.2, 0.4, 0.6, 0.8, 1];
const H = Dimensions.get("window").height;

// اسم الملف "Artist - Title" بيتقسم لفنان وعنوان
const parseName = (file: string) => {
  const n = file.replace(/\.[^/.]+$/, "");
  const i = n.indexOf(" - ");
  return i > 0
    ? { name: n.slice(i + 3).trim(), artist: n.slice(0, i).trim() }
    : { name: n, artist: "Unknown artist" };
};
const fmt = (s: number) => {
  const t = Number.isFinite(s) && s > 0 ? Math.floor(s) : 0;
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
};
const later = (fn: () => void) => setTimeout(fn, 350);

function Item({
  icon,
  label,
  onPress,
  danger,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  danger?: boolean;
}) {
  return (
    <Pressable style={styles.item} onPress={onPress}>
      <Ionicons name={icon} size={22} color={danger ? RED : "#fff"} />
      <Text style={[styles.itemText, danger && { color: RED }]}>{label}</Text>
    </Pressable>
  );
}

function Chip({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.chip, active && styles.chipActive]}
    >
      <Text style={styles.chipText}>{label}</Text>
    </Pressable>
  );
}

export default function Index() {
  const [songs, setSongs] = useState<Song[]>([]);
  const [favs, setFavs] = useState<string[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [tab, setTab] = useState<Tab>("tracks");
  const [group, setGroup] = useState<Group>(null);
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [volume, setVolume] = useState(1);
  const [shuffle, setShuffle] = useState(false);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [full, setFull] = useState(false);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [scrub, setScrub] = useState<number | null>(null);

  const scrubRef = useRef<number | null>(null);
  const barW = useRef(1);
  const slide = useRef(new Animated.Value(0)).current;

  const player = useAudioPlayer(null);
  const status = useAudioPlayerStatus(player);

  useEffect(() => {
    setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: "doNotMix",
    }).catch(() => {});
  }, []);

  useEffect(() => {
    Animated.timing(slide, {
      toValue: full ? 1 : 0,
      duration: 250,
      useNativeDriver: true,
    }).start();
  }, [full]);
  const translateY = slide.interpolate({
    inputRange: [0, 1],
    outputRange: [H, 0],
  });

  const visible = useMemo(() => {
    let base = songs;
    if (group?.kind === "playlist") {
      const ids = playlists.find((p) => p.id === group.key)?.songIds ?? [];
      base = songs.filter((s) => ids.includes(s.id));
    } else if (group?.kind === "artist") {
      base = songs.filter((s) => s.artist === group.key);
    } else if (tab === "favs") {
      base = songs.filter((s) => favs.includes(s.id));
    }
    const q = query.trim().toLowerCase();
    return q
      ? base.filter((s) => `${s.name} ${s.artist}`.toLowerCase().includes(q))
      : base;
  }, [songs, favs, playlists, tab, group, query]);

  const collections = useMemo(() => {
    if (tab === "playlists")
      return playlists.map((p) => ({
        key: p.id,
        title: p.name,
        count: p.songIds.length,
      }));
    const m: Record<string, number> = {};
    songs.forEach((s) => (m[s.artist] = (m[s.artist] ?? 0) + 1));
    return Object.entries(m).map(([key, count]) => ({
      key,
      title: key,
      count,
    }));
  }, [tab, playlists, songs]);
  const showCollections = !group && (tab === "playlists" || tab === "artists");

  const current = songs.find((s) => s.id === currentId) ?? null;
  const curFav = current ? favs.includes(current.id) : false;
  const dur = status.duration || 0;
  const ratio = scrub ?? (dur ? Math.min(status.currentTime / dur, 1) : 0);

  async function pick() {
    const r = await DocumentPicker.getDocumentAsync({
      type: "audio/*",
      multiple: true,
    });
    if (r.canceled) return;
    const added = r.assets.map((a) => ({
      id: a.uri,
      uri: a.uri,
      ...parseName(a.name),
    }));
    setSongs((prev) => [
      ...prev,
      ...added.filter((a) => !prev.some((p) => p.id === a.id)),
    ]);
  }

  function play(song: Song) {
    player.replace({ uri: song.uri });
    player.setPlaybackRate(speed);
    player.volume = volume;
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
    play(visible[i === -1 ? 0 : (i + dir + visible.length) % visible.length]);
  }

  function togglePlay() {
    if (!current) {
      if (visible.length > 0) play(visible[0]);
      return;
    }
    if (status.playing) player.pause();
    else player.play();
  }

  const playAll = () => {
    setShuffle(false);
    if (visible.length > 0) play(visible[0]);
  };
  const shufflePlay = () => {
    setShuffle(true);
    if (visible.length > 0)
      play(visible[Math.floor(Math.random() * visible.length)]);
  };

  const toggleFav = (id: string) =>
    setFavs((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );

  function chooseSpeed(n: number) {
    setSpeed(n);
    player.setPlaybackRate(n);
  }
  function chooseVolume(v: number) {
    setVolume(v);
    player.volume = v;
  }

  function newPlaylist(song?: Song) {
    Alert.prompt("New playlist", "Playlist name", (text) => {
      const name = text?.trim();
      if (!name) return;
      setPlaylists((p) => [
        ...p,
        { id: String(Date.now()), name, songIds: song ? [song.id] : [] },
      ]);
    });
  }

  function addToPlaylist(song: Song, plId: string) {
    setPlaylists((prev) =>
      prev.map((p) =>
        p.id === plId && !p.songIds.includes(song.id)
          ? { ...p, songIds: [...p.songIds, song.id] }
          : p,
      ),
    );
    setSheet(null);
  }

  function deletePlaylist(id: string) {
    setPlaylists((p) => p.filter((x) => x.id !== id));
    setGroup(null);
  }

  function removeSong(s: Song) {
    setSheet(null);
    later(() =>
      Alert.alert("Delete", `Remove "${s.name}" from the app?`, [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            if (s.id === currentId) {
              player.pause();
              setCurrentId(null);
              setFull(false);
            }
            setSongs((p) => p.filter((x) => x.id !== s.id));
            setFavs((p) => p.filter((x) => x !== s.id));
            setPlaylists((p) =>
              p.map((pl) => ({
                ...pl,
                songIds: pl.songIds.filter((x) => x !== s.id),
              })),
            );
          },
        },
      ]),
    );
  }

  function shareSong(s: Song) {
    setSheet(null);
    later(() => Share.share({ url: s.uri }));
  }

  function showDetails(s: Song) {
    setSheet(null);
    later(() =>
      Alert.alert(
        "Details",
        `Name: ${s.name}\nArtist: ${s.artist}\nFormat: ${(s.uri.split(".").pop() ?? "").toUpperCase()}`,
      ),
    );
  }

  function receiveHint() {
    setSheet(null);
    later(() =>
      Alert.alert(
        "AirDrop / ShareIt / Bluetooth",
        'Send the songs to your iPhone first. When they arrive they are saved in the Files app, then tap "Open Files" to pick them.',
        [
          { text: "Cancel", style: "cancel" },
          { text: "Open Files", onPress: pick },
        ],
      ),
    );
  }

  const seekAt = (x: number) => {
    const r = Math.max(0, Math.min(x / barW.current, 1));
    scrubRef.current = r;
    setScrub(r);
  };
  const seekDone = () => {
    if (scrubRef.current !== null && dur) {
      const pos = scrubRef.current * dur;
      player.seekTo(pos);
      mcDo(() =>
        MC.MediaControl.updatePlaybackState(
          status.playing ? MC.PlaybackState.PLAYING : MC.PlaybackState.PAUSED,
          pos,
          status.playing ? speed : 0,
        ),
      );
    }
    scrubRef.current = null;
    setScrub(null);
  };

  useEffect(() => {
    if (status.didJustFinish) step(1);
  }, [status.didJustFinish]);

  // ---- أزرار شاشة القفل / مركز التحكم ----
  const mcReady = useRef<Promise<unknown> | null>(null);
  const mcHandlers = useRef<any>({});
  mcHandlers.current = {
    play: () => player.play(),
    pause: () => player.pause(),
    next: () => step(1),
    prev: () => step(-1),
    seek: (p: number) => player.seekTo(p),
  };
  const mcDo = (fn: () => Promise<unknown>) => {
    if (MC) (mcReady.current ?? Promise.resolve()).then(fn).catch(() => {});
  };

  useEffect(() => {
    if (!MC) return;
    const { MediaControl, Command } = MC;
    mcReady.current = MediaControl.enableMediaControls({
      capabilities: [
        Command.PLAY,
        Command.PAUSE,
        Command.NEXT_TRACK,
        Command.PREVIOUS_TRACK,
        Command.SEEK,
      ],
      compactCapabilities: [
        Command.PREVIOUS_TRACK,
        Command.PLAY,
        Command.NEXT_TRACK,
      ],
    }).catch(() => {});
    const off = MediaControl.addListener((e: any) => {
      const h = mcHandlers.current;
      if (e.command === Command.PLAY) h.play();
      else if (e.command === Command.PAUSE) h.pause();
      else if (e.command === Command.NEXT_TRACK) h.next();
      else if (e.command === Command.PREVIOUS_TRACK) h.prev();
      else if (e.command === Command.SEEK) h.seek(e.data?.position ?? 0);
    });
    return () => {
      off?.();
    };
  }, []);

  // اسم الأغنية والفنان والمدة على شاشة القفل
  useEffect(() => {
    if (!current) return;
    mcDo(() =>
      MC.MediaControl.updateMetadata({
        title: current.name,
        artist: current.artist,
        duration: dur || undefined,
        elapsedTime: status.currentTime,
      }),
    );
  }, [currentId, dur]);

  // حالة التشغيل (شغال / واقف) والسرعة
  useEffect(() => {
    if (!current) return;
    mcDo(() =>
      MC.MediaControl.updatePlaybackState(
        status.playing ? MC.PlaybackState.PLAYING : MC.PlaybackState.PAUSED,
        status.currentTime,
        status.playing ? speed : 0,
      ),
    );
  }, [status.playing, currentId, speed]);

  const sheetTitle = {
    add: "Add music",
    sound: "Sound",
    settings: "Settings",
    options: sheet?.song?.name ?? "",
    addto: "Add to playlist",
  };
  const groupTitle =
    group?.kind === "playlist"
      ? playlists.find((p) => p.id === group.key)?.name
      : group?.key;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Music</Text>
        <View style={styles.headerIcons}>
          <Pressable
            onPress={() => {
              setSearching((s) => !s);
              setQuery("");
            }}
            hitSlop={10}
          >
            <Ionicons
              name={searching ? "close" : "search"}
              size={24}
              color="#fff"
            />
          </Pressable>
          <Pressable onPress={() => setMenuOpen((o) => !o)} hitSlop={10}>
            <Ionicons name="ellipsis-vertical" size={24} color="#fff" />
          </Pressable>
        </View>
      </View>

      {menuOpen && (
        <View style={styles.menu}>
          <Item
            icon="add-circle-outline"
            label="Add music"
            onPress={() => {
              setMenuOpen(false);
              setSheet({ kind: "add" });
            }}
          />
          <Item
            icon="volume-high-outline"
            label="Sound"
            onPress={() => {
              setMenuOpen(false);
              setSheet({ kind: "sound" });
            }}
          />
          <Item
            icon="settings-outline"
            label="Settings"
            onPress={() => {
              setMenuOpen(false);
              setSheet({ kind: "settings" });
            }}
          />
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
        {(["favs", "playlists", "tracks", "artists"] as const).map((t) => (
          <Pressable
            key={t}
            onPress={() => {
              setTab(t);
              setGroup(null);
            }}
            style={[styles.tab, tab === t && styles.tabActive]}
          >
            <Text style={[styles.tabText, tab === t && styles.tabTextActive]}>
              {
                {
                  favs: "Favorites",
                  playlists: "Playlists",
                  tracks: "Tracks",
                  artists: "Artists",
                }[t]
              }
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.listCard}>
        {showCollections ? (
          <FlatList
            data={collections}
            keyExtractor={(c) => c.key}
            ListHeaderComponent={
              tab === "playlists" ? (
                <Pressable style={styles.newPl} onPress={() => newPlaylist()}>
                  <Ionicons name="add" size={20} color="#fff" />
                  <Text style={styles.actionText}>New playlist</Text>
                </Pressable>
              ) : undefined
            }
            ListEmptyComponent={
              <Text style={styles.empty}>
                {tab === "playlists"
                  ? "No playlists yet."
                  : "No artists yet. Add songs first."}
              </Text>
            }
            renderItem={({ item }) => (
              <Pressable
                style={styles.row}
                onPress={() =>
                  setGroup({
                    kind: tab === "playlists" ? "playlist" : "artist",
                    key: item.key,
                  })
                }
              >
                <View style={styles.art}>
                  <Ionicons
                    name={tab === "playlists" ? "list" : "person"}
                    size={22}
                    color="#fff"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.songName} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text style={styles.artist}>{item.count} songs</Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color="#888" />
              </Pressable>
            )}
          />
        ) : (
          <FlatList
            data={visible}
            keyExtractor={(s) => s.id}
            ListHeaderComponent={
              <View>
                {group && (
                  <View style={styles.groupBar}>
                    <Pressable onPress={() => setGroup(null)} hitSlop={10}>
                      <Ionicons name="arrow-back" size={24} color="#fff" />
                    </Pressable>
                    <Text style={styles.groupTitle} numberOfLines={1}>
                      {groupTitle}
                    </Text>
                    {group.kind === "playlist" && (
                      <Pressable
                        onPress={() => deletePlaylist(group.key)}
                        hitSlop={10}
                      >
                        <Ionicons name="trash-outline" size={22} color={RED} />
                      </Pressable>
                    )}
                  </View>
                )}
                <View style={styles.actions}>
                  <Pressable style={styles.actionBtn} onPress={shufflePlay}>
                    <Text style={styles.actionText}>Shuffle Play</Text>
                  </Pressable>
                  <Pressable style={styles.actionBtn} onPress={playAll}>
                    <Text style={styles.actionText}>Play All</Text>
                  </Pressable>
                </View>
              </View>
            }
            ListEmptyComponent={
              <Text style={styles.empty}>
                {tab === "favs" && !group
                  ? "No favorites yet. Tap the heart on a track."
                  : "No tracks here yet. Menu → Add music."}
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
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[styles.songName, active && styles.activeText]}
                      numberOfLines={1}
                    >
                      {item.name}
                    </Text>
                    <Text style={styles.artist} numberOfLines={1}>
                      {item.artist}
                    </Text>
                  </View>
                  <Pressable onPress={() => toggleFav(item.id)} hitSlop={10}>
                    <Ionicons
                      name={fav ? "heart" : "heart-outline"}
                      size={22}
                      color={fav ? RED : "#888"}
                    />
                  </Pressable>
                  <Pressable
                    onPress={() => setSheet({ kind: "options", song: item })}
                    hitSlop={10}
                  >
                    <Ionicons
                      name="ellipsis-horizontal"
                      size={22}
                      color="#ccc"
                    />
                  </Pressable>
                </Pressable>
              );
            }}
          />
        )}
      </View>

      <View style={styles.mini}>
        <Pressable
          style={styles.miniLeft}
          onPress={() => current && setFull(true)}
        >
          <View style={styles.miniArt}>
            <Ionicons name="musical-note" size={20} color="#fff" />
          </View>
          <Text style={styles.miniName} numberOfLines={1}>
            {current ? current.name : "Nothing playing"}
          </Text>
        </Pressable>
        <Pressable onPress={() => step(-1)} hitSlop={8}>
          <Ionicons name="play-skip-back" size={26} color="#fff" />
        </Pressable>
        <Pressable onPress={togglePlay} hitSlop={8}>
          <Ionicons
            name={status.playing ? "pause" : "play"}
            size={32}
            color="#fff"
          />
        </Pressable>
        <Pressable onPress={() => step(1)} hitSlop={8}>
          <Ionicons name="play-skip-forward" size={26} color="#fff" />
        </Pressable>
      </View>

      <Animated.View
        pointerEvents={full ? "auto" : "none"}
        style={[styles.full, { transform: [{ translateY }] }]}
      >
        <View style={styles.fullTop}>
          <Pressable onPress={() => setFull(false)} hitSlop={12}>
            <Ionicons name="chevron-down" size={30} color="#fff" />
          </Pressable>
          <Text style={styles.fullLabel}>Now playing</Text>
          <Pressable
            onPress={() =>
              current && setSheet({ kind: "options", song: current })
            }
            hitSlop={12}
          >
            <Ionicons name="ellipsis-vertical" size={24} color="#fff" />
          </Pressable>
        </View>
        <View style={styles.cover}>
          <Ionicons name="musical-note" size={96} color="#fff" />
        </View>
        <Text style={styles.fullTitle} numberOfLines={1}>
          {current?.name ?? "Nothing playing"}
        </Text>
        <Text style={styles.fullArtist} numberOfLines={1}>
          {current?.artist ?? ""}
        </Text>

        <View
          style={styles.barTouch}
          onLayout={(e) => (barW.current = e.nativeEvent.layout.width || 1)}
          onStartShouldSetResponder={() => true}
          onResponderGrant={(e) => seekAt(e.nativeEvent.locationX)}
          onResponderMove={(e) => seekAt(e.nativeEvent.locationX)}
          onResponderRelease={seekDone}
        >
          <View style={styles.barBg} pointerEvents="none">
            <View style={[styles.barFill, { width: `${ratio * 100}%` }]} />
          </View>
          <View
            pointerEvents="none"
            style={[styles.thumb, { left: `${ratio * 100}%` }]}
          />
        </View>
        <View style={styles.timeRow}>
          <Text style={styles.time}>
            {fmt(scrub !== null ? scrub * dur : status.currentTime)}
          </Text>
          <Text style={styles.time}>{fmt(dur)}</Text>
        </View>

        <View style={styles.controls}>
          <Pressable
            onPress={() =>
              current && setSheet({ kind: "addto", song: current })
            }
            hitSlop={10}
          >
            <Ionicons name="list" size={28} color="#fff" />
          </Pressable>
          <Pressable onPress={() => step(-1)} hitSlop={10}>
            <Ionicons name="play-skip-back" size={34} color="#fff" />
          </Pressable>
          <Pressable onPress={togglePlay} style={styles.bigPlay}>
            <Ionicons
              name={status.playing ? "pause" : "play"}
              size={38}
              color="#fff"
            />
          </Pressable>
          <Pressable onPress={() => step(1)} hitSlop={10}>
            <Ionicons name="play-skip-forward" size={34} color="#fff" />
          </Pressable>
          <Pressable
            onPress={() => current && toggleFav(current.id)}
            hitSlop={10}
          >
            <Ionicons
              name={curFav ? "heart" : "heart-outline"}
              size={28}
              color={curFav ? RED : "#fff"}
            />
          </Pressable>
        </View>
      </Animated.View>

      <Modal
        transparent
        animationType="fade"
        visible={!!sheet}
        onRequestClose={() => setSheet(null)}
      >
        <Pressable style={styles.backdrop} onPress={() => setSheet(null)}>
          <Pressable style={styles.sheet} onPress={() => {}}>
            {sheet && (
              <Text style={styles.sheetTitle} numberOfLines={1}>
                {sheetTitle[sheet.kind]}
              </Text>
            )}

            {sheet?.kind === "add" && (
              <>
                <Item
                  icon="folder-open-outline"
                  label="From Files"
                  onPress={() => {
                    setSheet(null);
                    later(pick);
                  }}
                />
                <Item
                  icon="cloud-outline"
                  label="From Google Drive / iCloud"
                  onPress={() => {
                    setSheet(null);
                    later(pick);
                  }}
                />
                <Item
                  icon="share-social-outline"
                  label="AirDrop / ShareIt / Bluetooth"
                  onPress={receiveHint}
                />
              </>
            )}

            {sheet?.kind === "sound" && (
              <View style={styles.chips}>
                {VOLUMES.map((v) => (
                  <Chip
                    key={v}
                    label={`${v * 100}%`}
                    active={v === volume}
                    onPress={() => chooseVolume(v)}
                  />
                ))}
              </View>
            )}

            {sheet?.kind === "settings" && (
              <>
                <Text style={styles.sheetSub}>Playback speed</Text>
                <View style={styles.chips}>
                  {SPEEDS.map((s) => (
                    <Chip
                      key={s}
                      label={`${s}x`}
                      active={s === speed}
                      onPress={() => chooseSpeed(s)}
                    />
                  ))}
                </View>
              </>
            )}

            {sheet?.kind === "options" && sheet.song && (
              <>
                <Item
                  icon="list-outline"
                  label="Add to playlist"
                  onPress={() => setSheet({ kind: "addto", song: sheet.song })}
                />
                <Item
                  icon="trash-outline"
                  label="Delete"
                  danger
                  onPress={() => removeSong(sheet.song!)}
                />
                <Item
                  icon="share-outline"
                  label="Share"
                  onPress={() => shareSong(sheet.song!)}
                />
                <Item
                  icon="information-circle-outline"
                  label="Details"
                  onPress={() => showDetails(sheet.song!)}
                />
              </>
            )}

            {sheet?.kind === "addto" && sheet.song && (
              <>
                {playlists.map((p) => (
                  <Item
                    key={p.id}
                    icon="list"
                    label={p.name}
                    onPress={() => addToPlaylist(sheet.song!, p.id)}
                  />
                ))}
                <Item
                  icon="add"
                  label="New playlist"
                  onPress={() => {
                    const s = sheet.song;
                    setSheet(null);
                    later(() => newPlaylist(s));
                  }}
                />
              </>
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#000", paddingTop: 56 },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 20,
  },
  title: { color: "#fff", fontSize: 26, fontWeight: "700" },
  headerIcons: { flexDirection: "row", gap: 22 },
  menu: {
    position: "absolute",
    top: 100,
    right: 16,
    zIndex: 10,
    backgroundColor: "#1a1a1a",
    borderRadius: 10,
    paddingVertical: 4,
    minWidth: 180,
    elevation: 8,
  },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 13,
    paddingHorizontal: 16,
  },
  itemText: { color: "#fff", fontSize: 16 },
  search: {
    backgroundColor: "#1a1a1a",
    color: "#fff",
    marginHorizontal: 16,
    marginTop: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    fontSize: 16,
  },
  tabs: { flexDirection: "row", justifyContent: "space-around", marginTop: 14 },
  tab: {
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderBottomWidth: 3,
    borderBottomColor: "transparent",
  },
  tabActive: { borderBottomColor: RED },
  tabText: { color: "#888", fontSize: 14, fontWeight: "600" },
  tabTextActive: { color: "#fff" },
  listCard: {
    flex: 1,
    backgroundColor: "#0d0d0d",
    margin: 12,
    borderRadius: 16,
    overflow: "hidden",
  },
  groupBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: 14,
    paddingTop: 14,
  },
  groupTitle: { flex: 1, color: "#fff", fontSize: 18, fontWeight: "700" },
  actions: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 12,
    paddingVertical: 12,
  },
  actionBtn: {
    borderWidth: 1,
    borderColor: RED,
    borderRadius: 18,
    paddingVertical: 7,
    paddingHorizontal: 18,
  },
  actionText: { color: "#fff", fontSize: 13, fontWeight: "600" },
  newPl: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    alignSelf: "center",
    marginVertical: 12,
    borderWidth: 1,
    borderColor: RED,
    borderRadius: 18,
    paddingVertical: 7,
    paddingHorizontal: 18,
  },
  empty: {
    color: "#aaa",
    textAlign: "center",
    marginTop: 40,
    paddingHorizontal: 20,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    paddingHorizontal: 14,
    gap: 12,
  },
  art: {
    width: 46,
    height: 46,
    borderRadius: 8,
    backgroundColor: RED_DARK,
    alignItems: "center",
    justifyContent: "center",
  },
  songName: { color: "#fff", fontSize: 16 },
  artist: { color: "#999", fontSize: 13, marginTop: 2 },
  activeText: { color: RED, fontWeight: "700" },
  mini: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: "#141414",
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 30,
    borderTopWidth: 1,
    borderTopColor: "#2a2a2a",
  },
  miniLeft: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12 },
  miniArt: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: RED_DARK,
    alignItems: "center",
    justifyContent: "center",
  },
  miniName: { flex: 1, color: "#fff", fontSize: 15 },
  full: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 20,
    backgroundColor: "#000",
    paddingTop: 56,
    paddingHorizontal: 24,
  },
  fullTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  fullLabel: { color: "#aaa", fontSize: 14 },
  cover: {
    alignSelf: "center",
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: RED_DARK,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 36,
  },
  fullTitle: {
    color: "#fff",
    fontSize: 22,
    fontWeight: "700",
    textAlign: "center",
    marginTop: 28,
  },
  fullArtist: {
    color: "#999",
    fontSize: 15,
    textAlign: "center",
    marginTop: 4,
  },
  barTouch: { height: 36, justifyContent: "center", marginTop: 28 },
  barBg: {
    height: 4,
    borderRadius: 2,
    backgroundColor: "#333",
    overflow: "hidden",
  },
  barFill: { height: 4, backgroundColor: RED },
  thumb: {
    position: "absolute",
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: "#fff",
    marginLeft: -7,
    top: 11,
  },
  timeRow: { flexDirection: "row", justifyContent: "space-between" },
  time: { color: "#999", fontSize: 12 },
  controls: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 28,
  },
  bigPlay: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: RED,
    alignItems: "center",
    justifyContent: "center",
  },
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: "#1a1a1a",
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 16,
    paddingBottom: 36,
    paddingHorizontal: 8,
  },
  sheetTitle: {
    color: "#fff",
    fontSize: 17,
    fontWeight: "700",
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  sheetSub: {
    color: "#999",
    fontSize: 13,
    paddingHorizontal: 16,
    marginTop: 4,
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 10, padding: 16 },
  chip: {
    borderWidth: 1,
    borderColor: "#444",
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  chipActive: { backgroundColor: RED_DARK, borderColor: RED },
  chipText: { color: "#fff", fontSize: 15, fontWeight: "600" },
});
