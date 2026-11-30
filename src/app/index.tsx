import { Ionicons } from "@expo/vector-icons";
import {
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
} from "expo-audio";
import * as DocumentPicker from "expo-document-picker";
import { Directory, File, Paths } from "expo-file-system";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Animated,
  Dimensions,
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// expo-media-control بيشتغل في النسخة المثبتة (IPA) بس، مش في Expo Go
let MC: any = null;
try {
  MC = require("expo-media-control");
} catch {}

type Song = { id: string; file: string; name: string; artist: string };
type Playlist = { id: string; name: string; songIds: string[] };
type Tab = "favs" | "playlists" | "tracks" | "artists";
type Group = { kind: "playlist" | "artist"; key: string } | null;
type Sheet = {
  kind: "add" | "sound" | "settings" | "options" | "addto";
  song?: Song;
} | null;
type IconName = keyof typeof Ionicons.glyphMap;

const PALETTE = [
  ["Red", "#ff2d3d"],
  ["Orange", "#ff8a1f"],
  ["Yellow", "#ffd21f"],
  ["Green", "#2fd16b"],
  ["Teal", "#19c8c0"],
  ["Blue", "#3d8bff"],
  ["Purple", "#9b5cff"],
  ["Pink", "#ff5cae"],
];
const TITLES = {
  favs: "Favorites",
  playlists: "Playlists",
  tracks: "Home",
  artists: "Artists",
};
const SPEEDS = [0.75, 1, 1.25, 1.5, 2];
const VOLUMES = [0.2, 0.4, 0.6, 0.8, 1];
const H = Dimensions.get("window").height;

// الأغاني بتتنسخ لفولدر دائم عشان تفضل موجودة بعد ما تقفل التطبيق
const songsDir = new Directory(Paths.document, "songs");
const libFile = new File(Paths.document, "library.json");
const uriOf = (s: Song) => new File(songsDir, s.file).uri;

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
const rgb = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const shade = (hex: string, f: number) =>
  "#" +
  rgb(hex)
    .map((v) =>
      Math.round(v * f)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("");
const isLight = (hex: string) => {
  const [r, g, b] = rgb(hex);
  return 0.299 * r + 0.587 * g + 0.114 * b > 150;
};

export default function Index() {
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const [songs, setSongs] = useState<Song[]>([]);
  const [favs, setFavs] = useState<string[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [accent, setAccent] = useState("#ff2d3d");
  const [loaded, setLoaded] = useState(false);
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

  const on = isLight(accent) ? "#000" : "#fff";
  const s = useMemo(
    () => makeStyles(accent, shade(accent, isLight(accent) ? 0.5 : 0.78), on),
    [accent, on],
  );

  // ---- تحميل وحفظ المكتبة ----
  useEffect(() => {
    (async () => {
      try {
        if (!songsDir.exists) songsDir.create();
        if (libFile.exists) {
          const d = JSON.parse(await libFile.text());
          setSongs(
            (d.songs ?? []).filter(
              (x: Song) => new File(songsDir, x.file).exists,
            ),
          );
          setFavs(d.favs ?? []);
          setPlaylists(d.playlists ?? []);
          if (d.accent) setAccent(d.accent);
          if (d.speed) setSpeed(d.speed);
          if (typeof d.volume === "number") setVolume(d.volume);
        }
      } catch {}
      setLoaded(true);
    })();
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      if (!libFile.exists) libFile.create();
      libFile.write(
        JSON.stringify({ songs, favs, playlists, accent, speed, volume }),
      );
    } catch {}
  }, [loaded, songs, favs, playlists, accent, speed, volume]);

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

  // ---- القوائم ----
  const visible = useMemo(() => {
    let base = songs;
    if (group?.kind === "playlist") {
      const ids = playlists.find((p) => p.id === group.key)?.songIds ?? [];
      base = songs.filter((x) => ids.includes(x.id));
    } else if (group?.kind === "artist") {
      base = songs.filter((x) => x.artist === group.key);
    } else if (tab === "favs") {
      base = songs.filter((x) => favs.includes(x.id));
    }
    const q = query.trim().toLowerCase();
    return q
      ? base.filter((x) => `${x.name} ${x.artist}`.toLowerCase().includes(q))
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
    songs.forEach((x) => (m[x.artist] = (m[x.artist] ?? 0) + 1));
    return Object.entries(m).map(([key, count]) => ({
      key,
      title: key,
      count,
    }));
  }, [tab, playlists, songs]);
  const showCollections = !group && (tab === "playlists" || tab === "artists");

  const current = songs.find((x) => x.id === currentId) ?? null;
  const curFav = current ? favs.includes(current.id) : false;
  const dur = status.duration || 0;
  const ratio = scrub ?? (dur ? Math.min(status.currentTime / dur, 1) : 0);
  const groupTitle =
    group?.kind === "playlist"
      ? playlists.find((p) => p.id === group.key)?.name
      : group?.key;

  // ---- التشغيل ----
  async function pick() {
    const r = await DocumentPicker.getDocumentAsync({
      type: "audio/*",
      multiple: true,
      copyToCacheDirectory: true,
    });
    if (r.canceled) return;
    const added: Song[] = [];
    for (const a of r.assets) {
      try {
        const file = `${Date.now()}-${added.length}-${a.name.replace(/[^\w.\- ]+/g, "_")}`;
        await new File(a.uri).copy(new File(songsDir, file));
        added.push({ id: file, file, ...parseName(a.name) });
        try {
          new File(a.uri).delete();
        } catch {}
      } catch {}
    }
    if (added.length) setSongs((p) => [...p, ...added]);
    else
      Alert.alert("Could not add", "The files could not be copied. Try again.");
  }

  function play(song: Song) {
    try {
      player.replace({ uri: uriOf(song) });
      player.play();
    } catch {
      Alert.alert("Cannot play", "This file could not be opened.");
      return;
    }
    setCurrentId(song.id);
    try {
      player.setPlaybackRate(speed);
      player.volume = volume;
    } catch {}
  }

  function step(dir: 1 | -1) {
    if (songs.length === 0) {
      setSheet({ kind: "add" });
      return;
    }
    if (dir === -1 && current && status.currentTime > 3) {
      player.seekTo(0);
      return;
    }
    const list = visible.length ? visible : songs;
    if (shuffle && dir === 1) {
      play(list[Math.floor(Math.random() * list.length)]);
      return;
    }
    const i = list.findIndex((x) => x.id === currentId);
    play(list[i === -1 ? 0 : (i + dir + list.length) % list.length]);
  }

  function togglePlay() {
    if (songs.length === 0) {
      setSheet({ kind: "add" });
      return;
    }
    if (!current) {
      play((visible.length ? visible : songs)[0]);
      return;
    }
    if (status.playing) player.pause();
    else player.play();
  }

  const playAll = () => {
    setShuffle(false);
    if (visible.length) play(visible[0]);
  };
  const shufflePlay = () => {
    setShuffle(true);
    if (visible.length)
      play(visible[Math.floor(Math.random() * visible.length)]);
  };
  const toggleFav = (id: string) =>
    setFavs((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const chooseSpeed = (v: number) => {
    setSpeed(v);
    try {
      player.setPlaybackRate(v);
    } catch {}
  };
  const chooseVolume = (v: number) => {
    setVolume(v);
    try {
      player.volume = v;
    } catch {}
  };

  function newPlaylist(song?: Song) {
    Alert.prompt("New playlist", "Playlist name", (text) => {
      const name = text?.trim();
      if (name)
        setPlaylists((p) => [
          ...p,
          { id: String(Date.now()), name, songIds: song ? [song.id] : [] },
        ]);
    });
  }
  function addToPlaylist(song: Song, id: string) {
    setPlaylists((p) =>
      p.map((pl) =>
        pl.id === id && !pl.songIds.includes(song.id)
          ? { ...pl, songIds: [...pl.songIds, song.id] }
          : pl,
      ),
    );
    setSheet(null);
  }
  function deletePlaylist(id: string) {
    setPlaylists((p) => p.filter((x) => x.id !== id));
    setGroup(null);
  }
  function removeSong(song: Song) {
    setSheet(null);
    later(() =>
      Alert.alert("Delete", `Remove "${song.name}" from the app?`, [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            if (song.id === currentId) {
              player.pause();
              setCurrentId(null);
              setFull(false);
            }
            try {
              new File(songsDir, song.file).delete();
            } catch {}
            setSongs((p) => p.filter((x) => x.id !== song.id));
            setFavs((p) => p.filter((x) => x !== song.id));
            setPlaylists((p) =>
              p.map((pl) => ({
                ...pl,
                songIds: pl.songIds.filter((x) => x !== song.id),
              })),
            );
          },
        },
      ]),
    );
  }
  const shareSong = (song: Song) => {
    setSheet(null);
    later(() => Share.share({ url: uriOf(song) }));
  };
  const showDetails = (song: Song) => {
    setSheet(null);
    later(() =>
      Alert.alert(
        "Details",
        `Name: ${song.name}\nArtist: ${song.artist}\nFormat: ${(song.file.split(".").pop() ?? "").toUpperCase()}`,
      ),
    );
  };
  const receiveHint = () => {
    setSheet(null);
    later(() =>
      Alert.alert(
        "AirDrop / ShareIt / Bluetooth",
        'Send the songs to your iPhone first. They arrive in the Files app, then tap "Open Files" to pick them.',
        [
          { text: "Cancel", style: "cancel" },
          { text: "Open Files", onPress: pick },
        ],
      ),
    );
  };

  const seekAt = (x: number) => {
    const r = Math.max(0, Math.min(x / barW.current, 1));
    scrubRef.current = r;
    setScrub(r);
  };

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
  const playState = (pos: number) =>
    MC.MediaControl.updatePlaybackState(
      status.playing ? MC.PlaybackState.PLAYING : MC.PlaybackState.PAUSED,
      pos,
      status.playing ? speed : 0,
    );

  const seekDone = () => {
    if (scrubRef.current !== null && dur) {
      const pos = scrubRef.current * dur;
      player.seekTo(pos);
      mcDo(() => playState(pos));
    }
    scrubRef.current = null;
    setScrub(null);
  };

  useEffect(() => {
    if (status.didJustFinish) step(1);
  }, [status.didJustFinish]);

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

  useEffect(() => {
    if (!current) return;
    mcDo(() => playState(status.currentTime));
  }, [status.playing, currentId, speed]);

  // ---- عناصر مساعدة ----
  const opt = (
    icon: IconName,
    label: string,
    onPress: () => void,
    danger?: boolean,
  ) => (
    <Pressable key={label} style={s.item} onPress={onPress}>
      <Ionicons name={icon} size={22} color={danger ? accent : "#fff"} />
      <Text style={[s.itemText, danger && { color: accent }]}>{label}</Text>
    </Pressable>
  );
  const chip = (label: string, selected: boolean, onPress: () => void) => (
    <Pressable
      key={label}
      onPress={onPress}
      style={[s.chip, selected && s.chipOn]}
    >
      <Text style={s.chipText}>{label}</Text>
    </Pressable>
  );
  const sheetTitle = {
    add: "Add music",
    sound: "Sound",
    settings: "Settings",
    options: sheet?.song?.name ?? "",
    addto: "Add to playlist",
  };

  return (
    <View style={[s.container, { paddingTop: insets.top }]}>
      <View style={s.header}>
        <Text style={s.title}>{TITLES[tab]}</Text>
        <View style={s.icons}>
          <Pressable
            onPress={() => {
              setSearching((v) => !v);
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
        <View style={[s.menu, { top: insets.top + 56 }]}>
          {opt("add-circle-outline", "Add music", () => {
            setMenuOpen(false);
            setSheet({ kind: "add" });
          })}
          {opt("volume-high-outline", "Sound", () => {
            setMenuOpen(false);
            setSheet({ kind: "sound" });
          })}
          {opt("settings-outline", "Settings", () => {
            setMenuOpen(false);
            setSheet({ kind: "settings" });
          })}
          {opt("compass-outline", "Explore", () => {
            setMenuOpen(false);
            router.push("/explore");
          })}
        </View>
      )}

      {searching && (
        <TextInput
          style={s.search}
          placeholder="Search tracks"
          placeholderTextColor="#888"
          value={query}
          onChangeText={setQuery}
          autoFocus
        />
      )}

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={s.tabs}
        contentContainerStyle={s.tabsIn}
      >
        {(["favs", "playlists", "tracks", "artists"] as const).map((t) => (
          <Pressable
            key={t}
            onPress={() => {
              setTab(t);
              setGroup(null);
            }}
            style={[s.tab, tab === t && s.tabOn]}
          >
            <Text style={[s.tabText, tab === t && s.tabTextOn]}>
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
      </ScrollView>

      <View style={s.card}>
        {showCollections ? (
          <FlatList
            data={collections}
            keyExtractor={(c) => c.key}
            ListEmptyComponent={
              tab === "artists" ? (
                <Text style={s.empty}>No artists yet. Add songs first.</Text>
              ) : undefined
            }
            ListFooterComponent={
              tab === "playlists" ? (
                <Pressable
                  style={[s.row, s.addRow]}
                  onPress={() => newPlaylist()}
                >
                  <View style={s.addTile} />
                  <Ionicons
                    name="add"
                    size={20}
                    color="#fff"
                    style={{ marginRight: 14 }}
                  />
                  <Text style={s.songName}>Add playlist</Text>
                </Pressable>
              ) : undefined
            }
            renderItem={({ item }) => (
              <Pressable
                style={s.row}
                onPress={() =>
                  setGroup({
                    kind: tab === "playlists" ? "playlist" : "artist",
                    key: item.key,
                  })
                }
              >
                <View style={s.art}>
                  <Ionicons
                    name={tab === "playlists" ? "list" : "person"}
                    size={22}
                    color="#fff"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={s.songName} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text style={s.artist}>{item.count} songs</Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color="#888" />
              </Pressable>
            )}
          />
        ) : (
          <FlatList
            data={visible}
            keyExtractor={(x) => x.id}
            ListHeaderComponent={
              <View>
                {group && (
                  <View style={s.groupBar}>
                    <Pressable onPress={() => setGroup(null)} hitSlop={10}>
                      <Ionicons name="arrow-back" size={24} color="#fff" />
                    </Pressable>
                    <Text style={s.groupTitle} numberOfLines={1}>
                      {groupTitle}
                    </Text>
                    {group.kind === "playlist" && (
                      <Pressable
                        onPress={() => deletePlaylist(group.key)}
                        hitSlop={10}
                      >
                        <Ionicons
                          name="trash-outline"
                          size={22}
                          color={accent}
                        />
                      </Pressable>
                    )}
                  </View>
                )}
                <View style={s.actions}>
                  <Pressable style={s.pill} onPress={shufflePlay}>
                    <Text style={s.pillText}>Shuffle Play</Text>
                  </Pressable>
                  <Pressable style={s.pill} onPress={playAll}>
                    <Text style={s.pillText}>Play All</Text>
                  </Pressable>
                </View>
              </View>
            }
            ListEmptyComponent={
              <Text style={s.empty}>
                {tab === "favs" && !group
                  ? "No favorites yet. Tap the heart on a track."
                  : "No tracks here yet. Menu → Add music."}
              </Text>
            }
            renderItem={({ item }) => {
              const active = item.id === currentId;
              const fav = favs.includes(item.id);
              return (
                <Pressable style={s.row} onPress={() => play(item)}>
                  <View style={s.art}>
                    <Ionicons name="musical-note" size={22} color="#fff" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[s.songName, active && s.activeText]}
                      numberOfLines={1}
                    >
                      {item.name}
                    </Text>
                    <Text style={s.artist} numberOfLines={1}>
                      {item.artist}
                    </Text>
                  </View>
                  <Pressable onPress={() => toggleFav(item.id)} hitSlop={10}>
                    <Ionicons
                      name={fav ? "heart" : "heart-outline"}
                      size={22}
                      color={fav ? accent : "#888"}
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

      <View
        style={[s.mini, { marginBottom: Math.max(23, insets.bottom - 11) }]}
      >
        <Pressable style={s.miniLeft} onPress={() => current && setFull(true)}>
          <View style={s.miniArt}>
            <Ionicons name="musical-note" size={20} color="#fff" />
          </View>
          <Text style={s.miniName} numberOfLines={1}>
            {current ? current.name : "Nothing playing"}
          </Text>
        </Pressable>
        <Pressable onPress={() => step(-1)} hitSlop={10}>
          <Ionicons name="play-skip-back" size={26} color="#fff" />
        </Pressable>
        <Pressable onPress={togglePlay} hitSlop={10}>
          <Ionicons
            name={status.playing ? "pause" : "play"}
            size={32}
            color="#fff"
          />
        </Pressable>
        <Pressable onPress={() => step(1)} hitSlop={10}>
          <Ionicons name="play-skip-forward" size={26} color="#fff" />
        </Pressable>
      </View>

      <Animated.View
        pointerEvents={full ? "auto" : "none"}
        style={[
          s.full,
          {
            paddingTop: insets.top + 8,
            paddingBottom: insets.bottom + 16,
            transform: [{ translateY }],
          },
        ]}
      >
        <View style={s.fullTop}>
          <Pressable onPress={() => setFull(false)} hitSlop={12}>
            <Ionicons name="chevron-down" size={30} color="#fff" />
          </Pressable>
          <Text style={s.fullLabel}>Now playing</Text>
          <Pressable
            onPress={() =>
              current && setSheet({ kind: "options", song: current })
            }
            hitSlop={12}
          >
            <Ionicons name="ellipsis-vertical" size={24} color="#fff" />
          </Pressable>
        </View>
        <View style={s.cover}>
          <Ionicons name="musical-note" size={96} color="#fff" />
        </View>
        <Text style={s.fullTitle} numberOfLines={1}>
          {current?.name ?? "Nothing playing"}
        </Text>
        <Text style={s.fullArtist} numberOfLines={1}>
          {current?.artist ?? ""}
        </Text>
        <View
          style={s.barTouch}
          onLayout={(e) => (barW.current = e.nativeEvent.layout.width || 1)}
          onStartShouldSetResponder={() => true}
          onResponderGrant={(e) => seekAt(e.nativeEvent.locationX)}
          onResponderMove={(e) => seekAt(e.nativeEvent.locationX)}
          onResponderRelease={seekDone}
        >
          <View style={s.barBg} pointerEvents="none">
            <View style={[s.barFill, { width: `${ratio * 100}%` }]} />
          </View>
          <View
            pointerEvents="none"
            style={[s.thumb, { left: `${ratio * 100}%` }]}
          />
        </View>
        <View style={s.timeRow}>
          <Text style={s.time}>
            {fmt(scrub !== null ? scrub * dur : status.currentTime)}
          </Text>
          <Text style={s.time}>{fmt(dur)}</Text>
        </View>
        <View style={s.controls}>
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
          <Pressable onPress={togglePlay} style={s.bigPlay}>
            <Ionicons
              name={status.playing ? "pause" : "play"}
              size={38}
              color={on}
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
              color={curFav ? accent : "#fff"}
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
        <Pressable style={s.backdrop} onPress={() => setSheet(null)}>
          <Pressable
            style={[s.sheet, { paddingBottom: insets.bottom + 24 }]}
            onPress={() => {}}
          >
            {sheet && (
              <Text style={s.sheetTitle} numberOfLines={1}>
                {sheetTitle[sheet.kind]}
              </Text>
            )}

            {sheet?.kind === "add" && (
              <>
                {opt("folder-open-outline", "From Files", () => {
                  setSheet(null);
                  later(pick);
                })}
                {opt("cloud-outline", "From Google Drive / iCloud", () => {
                  setSheet(null);
                  later(pick);
                })}
                {opt(
                  "share-social-outline",
                  "AirDrop / ShareIt / Bluetooth",
                  receiveHint,
                )}
              </>
            )}

            {sheet?.kind === "sound" && (
              <View style={s.chips}>
                {VOLUMES.map((v) =>
                  chip(`${v * 100}%`, v === volume, () => chooseVolume(v)),
                )}
              </View>
            )}

            {sheet?.kind === "settings" && (
              <>
                <Text style={s.sheetSub}>Playback speed</Text>
                <View style={s.chips}>
                  {SPEEDS.map((v) =>
                    chip(`${v}x`, v === speed, () => chooseSpeed(v)),
                  )}
                </View>
                <Text style={s.sheetSub}>Choose app color</Text>
                <View style={s.swatches}>
                  {PALETTE.map(([name, hex]) => (
                    <Pressable
                      key={hex}
                      accessibilityLabel={name}
                      onPress={() => setAccent(hex)}
                      style={[
                        s.sw,
                        { backgroundColor: hex },
                        hex === accent && s.swOn,
                      ]}
                    >
                      {hex === accent && (
                        <Ionicons
                          name="checkmark"
                          size={24}
                          color={isLight(hex) ? "#000" : "#fff"}
                        />
                      )}
                    </Pressable>
                  ))}
                </View>
              </>
            )}

            {sheet?.kind === "options" && sheet.song && (
              <>
                {opt("list-outline", "Add to playlist", () =>
                  setSheet({ kind: "addto", song: sheet.song }),
                )}
                {opt(
                  "trash-outline",
                  "Delete",
                  () => removeSong(sheet.song!),
                  true,
                )}
                {opt("share-outline", "Share", () => shareSong(sheet.song!))}
                {opt("information-circle-outline", "Details", () =>
                  showDetails(sheet.song!),
                )}
              </>
            )}

            {sheet?.kind === "addto" && sheet.song && (
              <>
                {playlists.map((p) =>
                  opt("list", p.name, () => addToPlaylist(sheet.song!, p.id)),
                )}
                {opt("add", "New playlist", () => {
                  const song = sheet.song;
                  setSheet(null);
                  later(() => newPlaylist(song));
                })}
              </>
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const makeStyles = (a: string, dark: string, on: string) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: "#000" },
    header: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      paddingHorizontal: 20,
      paddingVertical: 8,
    },
    title: { color: "#fff", fontSize: 28, fontWeight: "700" },
    icons: { flexDirection: "row", gap: 22 },
    menu: {
      position: "absolute",
      right: 16,
      zIndex: 10,
      width: 200,
      backgroundColor: "#1a1a1a",
      borderRadius: 12,
      padding: 4,
      borderWidth: 1,
      borderColor: "#333",
      elevation: 8,
    },
    item: {
      flexDirection: "row",
      alignItems: "center",
      gap: 14,
      paddingVertical: 13,
      paddingHorizontal: 14,
    },
    itemText: { color: "#fff", fontSize: 16 },
    search: {
      backgroundColor: "#1a1a1a",
      color: "#fff",
      marginHorizontal: 16,
      marginTop: 8,
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderRadius: 12,
      fontSize: 16,
    },
    tabs: { flexGrow: 0, marginTop: 14 },
    tabsIn: { gap: 8, paddingHorizontal: 12, paddingBottom: 6 },
    tab: {
      paddingVertical: 9,
      paddingHorizontal: 13,
      borderRadius: 20,
      backgroundColor: "#1c1c1c",
      borderWidth: 1,
      borderColor: "#333",
      shadowColor: "#000",
      shadowOpacity: 0.6,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 3 },
    },
    tabOn: {
      backgroundColor: a,
      borderColor: a,
      shadowColor: a,
      shadowOpacity: 0.45,
      shadowRadius: 14,
    },
    tabText: { color: "#bbb", fontSize: 13, fontWeight: "600" },
    tabTextOn: { color: on },
    card: {
      flex: 1,
      backgroundColor: "#0d0d0d",
      marginTop: 8,
      marginHorizontal: 12,
      marginBottom: 13,
      borderRadius: 26,
      overflow: "hidden",
    },
    groupBar: {
      flexDirection: "row",
      alignItems: "center",
      gap: 14,
      paddingHorizontal: 16,
      paddingTop: 16,
    },
    groupTitle: { flex: 1, color: "#fff", fontSize: 18, fontWeight: "700" },
    actions: {
      flexDirection: "row",
      justifyContent: "center",
      gap: 12,
      paddingVertical: 12,
    },
    pill: {
      borderWidth: 1,
      borderColor: a,
      borderRadius: 18,
      paddingVertical: 7,
      paddingHorizontal: 18,
    },
    pillText: { color: "#fff", fontSize: 13, fontWeight: "600" },
    empty: {
      color: "#aaa",
      textAlign: "center",
      marginTop: 40,
      paddingHorizontal: 20,
    },
    row: {
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: 9,
      paddingHorizontal: 14,
      gap: 12,
    },
    addRow: { paddingLeft: 18, gap: 0 },
    addTile: {
      width: 46,
      height: 46,
      borderRadius: 8,
      borderWidth: 2,
      borderColor: "#8a8378",
      marginRight: 17,
    },
    art: {
      width: 46,
      height: 46,
      borderRadius: 8,
      backgroundColor: dark,
      alignItems: "center",
      justifyContent: "center",
    },
    songName: { color: "#fff", fontSize: 16 },
    artist: { color: "#a0a0a0", fontSize: 13, marginTop: 2 },
    activeText: { color: a, fontWeight: "700" },
    mini: {
      flexDirection: "row",
      alignItems: "center",
      gap: 14,
      marginHorizontal: 12,
      paddingVertical: 10,
      paddingLeft: 10,
      paddingRight: 18,
      backgroundColor: "#1a1a1a",
      borderWidth: 1,
      borderColor: "#333",
      borderRadius: 26,
      shadowColor: "#000",
      shadowOpacity: 0.7,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 8 },
    },
    miniLeft: { flex: 1, flexDirection: "row", alignItems: "center", gap: 12 },
    miniArt: {
      width: 40,
      height: 40,
      borderRadius: 20,
      backgroundColor: dark,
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
      backgroundColor: dark,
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
      color: "#a0a0a0",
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
    barFill: { height: 4, backgroundColor: a },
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
    time: { color: "#a0a0a0", fontSize: 12 },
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
      backgroundColor: a,
      alignItems: "center",
      justifyContent: "center",
    },
    backdrop: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.65)",
      justifyContent: "flex-end",
    },
    sheet: {
      backgroundColor: "#1a1a1a",
      borderTopLeftRadius: 26,
      borderTopRightRadius: 26,
      paddingTop: 20,
      paddingHorizontal: 12,
    },
    sheetTitle: {
      color: "#fff",
      fontSize: 20,
      fontWeight: "700",
      paddingHorizontal: 8,
      paddingBottom: 4,
    },
    sheetSub: {
      color: "#a0a0a0",
      fontSize: 13,
      paddingHorizontal: 8,
      marginTop: 20,
    },
    chips: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      padding: 8,
      paddingTop: 10,
    },
    chip: {
      minWidth: 56,
      height: 44,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: "#444",
      alignItems: "center",
      justifyContent: "center",
      paddingHorizontal: 12,
    },
    chipOn: { backgroundColor: dark, borderColor: a },
    chipText: { color: "#fff", fontSize: 15, fontWeight: "600" },
    swatches: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 14,
      paddingHorizontal: 8,
      paddingTop: 12,
      paddingBottom: 8,
    },
    sw: {
      width: 44,
      height: 44,
      borderRadius: 22,
      borderWidth: 3,
      borderColor: "transparent",
      alignItems: "center",
      justifyContent: "center",
    },
    swOn: { borderColor: "#fff" },
  });
