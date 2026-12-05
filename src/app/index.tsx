import { Ionicons } from "@expo/vector-icons";
import { File } from "expo-file-system";
import { useRouter } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Animated,
  Dimensions,
  FlatList,
  Image,
  Keyboard,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Song, artUri, getDir, uriOf, useApp } from "../lib/app";
import { Theme } from "../lib/theme";
import { Slider, Tap, buzz } from "../lib/ui";

type Tab = "favs" | "playlists" | "tracks" | "artists";
type Group = { kind: "playlist" | "artist"; key: string } | null;
type Sheet = { kind: "add" | "addto" | "sort" | "speed"; song?: Song } | null;
type Pop = {
  kind: "song" | "menu" | "playlist";
  song?: Song;
  y: number;
} | null;
type Prompt = {
  title: string;
  onSubmit: (v: string) => void;
  value: string;
} | null;
type Picker = { plId: string; source: string; sel: string[] } | null;

const H = Dimensions.get("window").height;
const ROW_H = 62,
  H_HEAD = 52,
  H_TABS = 50,
  H_SEARCH = 52;
const LET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ#".split("");
const TITLES = {
  favs: "Favorites",
  playlists: "Playlists",
  tracks: "Home",
  artists: "Artists",
};
const TABS: [Tab, string][] = [
  ["favs", "Favorites"],
  ["playlists", "Playlists"],
  ["tracks", "Tracks"],
  ["artists", "Artists"],
];
const SORTS: [string, string][] = [
  ["title", "Title A–Z"],
  ["artist", "Artist A–Z"],
  ["recent", "Recently added"],
];

const fmt = (s: number) => {
  const t = Number.isFinite(s) && s > 0 ? Math.floor(s) : 0;
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
};
const letterOf = (x: Song, key: string) => {
  const c = (
    (key === "artist" ? x.artist : x.name).trim()[0] ?? "#"
  ).toUpperCase();
  return /[A-Z]/.test(c) ? c : "#";
};
const hash = (t: string) => [...t].reduce((a, c) => a + c.charCodeAt(0), 0);
const sortSongs = (list: Song[], key: string) =>
  key === "recent"
    ? [...list].reverse()
    : [...list].sort((a, b) =>
        key === "artist"
          ? a.artist.localeCompare(b.artist) || a.name.localeCompare(b.name)
          : a.name.localeCompare(b.name),
      );

export default function Index() {
  const app = useApp();
  const {
    songs,
    favs,
    playlists,
    broken,
    loaded,
    theme: T,
    currentId,
    current,
    status,
    shuffle,
    repeat,
    sortKey,
    showDur,
    speed,
    toast,
  } = app;
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const s = useMemo(() => makeStyles(T), [T]);

  const [tab, setTab] = useState<Tab>("tracks");
  const [group, setGroup] = useState<Group>(null);
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [panel, setPanel] = useState(false);
  const [pop, setPop] = useState<Pop>(null);
  const [sheet, setSheet] = useState<Sheet>(null);
  const [prompt, setPrompt] = useState<Prompt>(null);
  const [picker, setPicker] = useState<Picker>(null);
  const [full, setFull] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [scrub, setScrub] = useState<number | null>(null);
  const [letter, setLetter] = useState<string | null>(null);

  const listRef = useRef<FlatList<Song>>(null);
  const lastY = useRef(0);
  const scrubRef = useRef<number | null>(null);
  const barW = useRef(1);
  const slide = useRef(new Animated.Value(0)).current;
  const hide = useRef(new Animated.Value(0)).current;

  // ---- القوائم ----
  const sorted = useMemo(() => sortSongs(songs, sortKey), [songs, sortKey]);
  const visible = useMemo(() => {
    if (group?.kind === "playlist") {
      const ids = playlists.find((p: any) => p.id === group.key)?.songIds ?? [];
      return ids
        .map((id: string) => songs.find((x: Song) => x.id === id))
        .filter(Boolean) as Song[];
    }
    if (group?.kind === "artist")
      return sorted.filter((x) => x.artist === group.key);
    return tab === "favs" ? sorted.filter((x) => favs.includes(x.id)) : sorted;
  }, [songs, sorted, favs, playlists, tab, group]);
  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q
      ? sorted.filter((x) => `${x.name} ${x.artist}`.toLowerCase().includes(q))
      : [];
  }, [sorted, query]);
  const collections = useMemo(() => {
    if (tab === "playlists")
      return playlists.map((p: any) => ({
        key: p.id,
        title: p.name,
        count: p.songIds.length,
      }));
    const m: Record<string, number> = {};
    songs.forEach((x: Song) => (m[x.artist] = (m[x.artist] ?? 0) + 1));
    return Object.entries(m).map(([key, count]) => ({
      key,
      title: key,
      count,
    }));
  }, [tab, playlists, songs]);
  const showCollections = !group && (tab === "playlists" || tab === "artists");
  const headH = 104 + (group ? 62 : 0);
  const railOn =
    !showCollections &&
    sortKey !== "recent" &&
    group?.kind !== "playlist" &&
    visible.length > 0;
  const firstIdx = useMemo(() => {
    const m: Record<string, number> = {};
    visible.forEach((x, i) => {
      const l = letterOf(x, sortKey);
      if (m[l] === undefined) m[l] = i;
    });
    return m;
  }, [visible, sortKey]);
  const group_ =
    group?.kind === "playlist"
      ? playlists.find((p: any) => p.id === group.key)
      : null;
  const groupTitle = group_ ? group_.name : group?.key;
  const sortLabel = SORTS.find(([k]) => k === sortKey)?.[1];
  const dur = status.duration || 0;
  const ratio = scrub ?? (dur ? Math.min(status.currentTime / dur, 1) : 0);
  const miniBottom = Math.max(23, insets.bottom - 11);

  // ---- الهيدر بيختفي لما تسكرول لتحت وبيرجع لما تسكرول لفوق ----
  const hid = hidden && !searching && !app.screenReader;
  useEffect(() => {
    if (app.reduceMotion) hide.setValue(hid ? 1 : 0);
    else
      Animated.timing(hide, {
        toValue: hid ? 1 : 0,
        duration: 200,
        useNativeDriver: false,
      }).start();
  }, [hid]);
  const hA = hide.interpolate({ inputRange: [0, 1], outputRange: [H_HEAD, 0] });
  const hB = hide.interpolate({ inputRange: [0, 1], outputRange: [H_TABS, 0] });
  const hO = hide.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });
  const onScroll = (e: any) => {
    const y = e.nativeEvent.contentOffset.y;
    const dy = y - lastY.current;
    lastY.current = y;
    if (y < 24) setHidden(false);
    else if (dy > 8) setHidden(true);
    else if (dy < -8) setHidden(false);
  };

  useEffect(() => {
    if (app.reduceMotion) slide.setValue(full ? 1 : 0);
    else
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

  // ---- شريط الحروف ----
  const railInfo = useRef({ firstIdx, headH, h: 1 });
  railInfo.current.firstIdx = firstIdx;
  railInfo.current.headH = headH;
  const jump = (y: number) => {
    const { firstIdx: f, headH: hh, h } = railInfo.current;
    let i = Math.max(
      0,
      Math.min(LET.length - 1, Math.floor((y / h) * LET.length)),
    );
    setLetter(LET[i]);
    while (i < LET.length && f[LET[i]] === undefined) i++;
    if (i < LET.length)
      listRef.current?.scrollToOffset({
        offset: hh + ROW_H * f[LET[i]],
        animated: false,
      });
  };
  const railPan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (e) => {
        buzz();
        jump(e.nativeEvent.locationY);
      },
      onPanResponderMove: (e) => jump(e.nativeEvent.locationY),
      onPanResponderRelease: () => setLetter(null),
      onPanResponderTerminate: () => setLetter(null),
    }),
  ).current;

  // ---- أفعال ----
  const openTab = (t: Tab) => {
    setTab(t);
    setGroup(null);
    setHidden(false);
  };
  const closeSearch = () => {
    setSearching(false);
    setQuery("");
    setPanel(false);
    Keyboard.dismiss();
  };
  const ask = (title: string, value: string, onSubmit: (v: string) => void) =>
    setPrompt({ title, value, onSubmit });
  const newPlaylist = (song?: Song) =>
    ask("New playlist", "", (n) =>
      app.createPlaylist(n, song ? [song.id] : []),
    );
  const playAll = () => {
    app.setShuffle(false);
    if (visible.length) app.play(visible[0], visible);
  };
  const shufflePlay = () => {
    app.setShuffle(true);
    if (visible.length)
      app.play(visible[Math.floor(Math.random() * visible.length)], visible);
  };
  const needMusic = () => {
    if (songs.length) return false;
    setSheet({ kind: "add" });
    return true;
  };
  const toggle = () => {
    if (!needMusic()) app.togglePlay(visible.length ? visible : sorted);
  };
  const stepBy = (d: 1 | -1) => {
    if (!needMusic()) app.step(d);
  };
  const cycleRepeat = () =>
    app.setRepeat(repeat === "off" ? "all" : repeat === "all" ? "one" : "off");
  const details = (x: Song) => {
    let size = "";
    try {
      size = `\nSize: ${((new File(getDir(), x.file).size ?? 0) / 1048576).toFixed(1)} MB`;
    } catch {}
    Alert.alert(
      "Details",
      `Name: ${x.name}\nArtist: ${x.artist}\nFormat: ${(x.file.split(".").pop() ?? "").toUpperCase()}${x.dur ? `\nLength: ${fmt(x.dur)}` : ""}${size}`,
    );
  };
  const closePicker = () => {
    if (picker && picker.sel.length)
      Alert.alert(
        "Discard selection?",
        `${picker.sel.length} ${picker.sel.length === 1 ? "song is" : "songs are"} selected.`,
        [
          { text: "Keep selecting", style: "cancel" },
          {
            text: "Discard",
            style: "destructive",
            onPress: () => setPicker(null),
          },
        ],
      );
    else setPicker(null);
  };
  const seekAt = (x: number) => {
    const r = Math.max(0, Math.min(x / barW.current, 1));
    scrubRef.current = r;
    setScrub(r);
  };
  const seekDone = () => {
    if (scrubRef.current !== null && dur) app.seekTo(scrubRef.current * dur);
    scrubRef.current = null;
    setScrub(null);
  };

  const popTop = (y: number, h: number) =>
    Math.max(insets.top + 8, Math.min(y - 24, H - h - 24));
  const opt = (
    icon: any,
    label: string,
    onPress: () => void,
    danger?: boolean,
  ) => (
    <Tap
      key={label}
      style={s.item}
      onPress={onPress}
      accessibilityRole="menuitem"
    >
      <Ionicons name={icon} size={22} color={danger ? "#ff8a94" : "#fff"} />
      <Text style={[s.itemText, danger && { color: "#ff8a94" }]}>{label}</Text>
    </Tap>
  );
  const tile = (x: Song, size = 48, round = false) => (
    <View
      style={[
        s.tile,
        {
          width: size,
          height: size,
          borderRadius: round ? size / 2 : 12,
          backgroundColor: T.tints[hash(x.name) % 3],
          overflow: "hidden",
        },
      ]}
    >
      {x.art ? (
        <Image
          source={{ uri: artUri(x) }}
          style={{ width: size, height: size }}
        />
      ) : (
        <Text style={[s.tileT, { fontSize: size * 0.4 }]}>
          {[...x.name.trim()][0]?.toUpperCase() ?? "♪"}
        </Text>
      )}
    </View>
  );

  // ---- الصفوف ----
  const renderSong = ({ item }: { item: Song }) => {
    if (broken.includes(item.id))
      return (
        <View style={s.row}>
          <View style={[s.tile, { backgroundColor: "#2a2a2e" }]}>
            <Ionicons name="warning-outline" size={22} color="#ff8a94" />
          </View>
          <View style={s.tx}>
            <Text style={s.nm} numberOfLines={1}>
              {item.name}
            </Text>
            <Text style={[s.ar, { color: "#ff8a94" }]}>
              Can’t open this file
            </Text>
          </View>
          <Tap
            style={s.btnGhost}
            onPress={() => app.removeSong(item)}
            accessibilityLabel={`Remove ${item.name}`}
          >
            <Text style={s.btnGhostT}>Remove</Text>
          </Tap>
        </View>
      );
    const active = item.id === currentId;
    const fav = favs.includes(item.id);
    return (
      <Tap
        style={[s.row, railOn && { paddingRight: 26 }]}
        onPress={() => app.play(item, visible)}
        accessibilityLabel={`${item.name}, ${item.artist}${active ? ", playing" : ""}`}
      >
        {tile(item)}
        <View style={s.tx}>
          <Text style={[s.nm, active && { color: T.text }]} numberOfLines={1}>
            {item.name}
          </Text>
          <Text style={s.ar} numberOfLines={1}>
            {item.artist}
          </Text>
        </View>
        {active && status.playing && (
          <Ionicons name="stats-chart" size={18} color={T.text} />
        )}
        {showDur && !!item.dur && <Text style={s.dur}>{fmt(item.dur)}</Text>}
        <Tap
          style={s.ib}
          onPress={() => app.toggleFav(item.id)}
          accessibilityLabel={`${fav ? "Remove" : "Add"} ${item.name} ${fav ? "from" : "to"} favorites`}
        >
          <Ionicons
            name={fav ? "heart" : "heart-outline"}
            size={22}
            color={fav ? T.text : "#a3a3ab"}
          />
        </Tap>
        <Tap
          style={s.ib}
          onPress={(e) =>
            setPop({ kind: "song", song: item, y: e.nativeEvent.pageY })
          }
          accessibilityLabel={`Options for ${item.name}`}
        >
          <Ionicons name="ellipsis-vertical" size={20} color="#d8d8de" />
        </Tap>
      </Tap>
    );
  };

  const actions = (
    <View style={s.acts}>
      <Tap style={[s.btn, s.btnOutline]} onPress={shufflePlay}>
        <Ionicons name="shuffle" size={18} color="#fff" />
        <Text style={s.btnT}>Shuffle</Text>
      </Tap>
      <Tap style={[s.btn, s.btnFill]} onPress={playAll}>
        <Ionicons name="play" size={18} color={T.on} />
        <Text style={[s.btnT, { color: T.on }]}>Play all</Text>
      </Tap>
    </View>
  );
  const listHeader = (
    <View>
      {group && (
        <View style={s.groupBar}>
          <Tap
            style={s.ib}
            onPress={() => {
              setGroup(null);
              setHidden(false);
            }}
            accessibilityLabel={`Back to ${tab}`}
          >
            <Ionicons name="chevron-back" size={24} color="#fff" />
          </Tap>
          <View style={s.tx}>
            <Text style={s.groupT} numberOfLines={1}>
              {groupTitle}
            </Text>
          </View>
          {group.kind === "playlist" && (
            <Tap
              style={s.ib}
              onPress={(e) =>
                setPop({ kind: "playlist", y: e.nativeEvent.pageY })
              }
              accessibilityLabel="Playlist options"
            >
              <Ionicons name="ellipsis-vertical" size={22} color="#fff" />
            </Tap>
          )}
        </View>
      )}
      <View style={s.lh}>
        <Text style={s.cnt}>
          {visible.length} {visible.length === 1 ? "song" : "songs"}
        </Text>
        {group?.kind !== "playlist" && (
          <Tap
            style={s.srt}
            onPress={() => setSheet({ kind: "sort" })}
            accessibilityLabel={`Sort: ${sortLabel}`}
          >
            <Ionicons name="swap-vertical" size={16} color="#e4e4e8" />
            <Text style={s.srtT}>{sortLabel}</Text>
          </Tap>
        )}
      </View>
      {actions}
    </View>
  );
  const emptyList = !loaded ? undefined : songs.length === 0 ? (
    <View style={s.empty}>
      <View style={s.ring}>
        <Ionicons name="musical-note" size={34} color="#a3a3ab" />
      </View>
      <Text style={s.h2}>No songs yet</Text>
      <Text style={s.p}>
        Songs you add stay in the app, so they’re here every time you open it.
      </Text>
      <Tap style={[s.btn, s.btnFill]} onPress={() => setSheet({ kind: "add" })}>
        <Ionicons name="add" size={18} color={T.on} />
        <Text style={[s.btnT, { color: T.on }]}>Add music</Text>
      </Tap>
    </View>
  ) : group?.kind === "playlist" ? (
    <View style={s.empty}>
      <View style={s.ring}>
        <Ionicons name="list" size={34} color="#a3a3ab" />
      </View>
      <Text style={s.h2}>No songs in {groupTitle} yet</Text>
      <Text style={s.p}>Add songs from Tracks or from another playlist.</Text>
      <Tap
        style={[s.btn, s.btnFill]}
        onPress={() =>
          group_ && setPicker({ plId: group_.id, source: "tracks", sel: [] })
        }
      >
        <Ionicons name="add" size={18} color={T.on} />
        <Text style={[s.btnT, { color: T.on }]}>Add songs</Text>
      </Tap>
    </View>
  ) : (
    <View style={s.empty}>
      <Text style={s.h2}>
        {tab === "favs" ? "No favorites yet" : "No songs here yet"}
      </Text>
      <Text style={s.p}>
        {tab === "favs"
          ? "Tap the heart on any song to keep it here."
          : "Use the menu to add music."}
      </Text>
    </View>
  );
  const skeleton = Array.from({ length: 8 }, (_, i) => (
    <View key={i} style={s.row}>
      <View style={[s.tile, { backgroundColor: "#1c1c1f" }]} />
      <View style={s.tx}>
        <View style={s.sk1} />
        <View style={s.sk2} />
      </View>
    </View>
  ));

  const pickList = picker
    ? picker.source === "tracks"
      ? sorted
      : (playlists.find((p: any) => p.id === picker.source)?.songIds ?? [])
          .map((id: string) => songs.find((x: Song) => x.id === id))
          .filter(Boolean)
    : [];
  const target = picker
    ? playlists.find((p: any) => p.id === picker.plId)
    : null;
  const pickable = (pickList as Song[]).filter(
    (x) => !(target?.songIds ?? []).includes(x.id),
  );

  return (
    <View style={[s.container, { paddingTop: insets.top }]}>
      <Animated.View style={{ height: hA, opacity: hO, overflow: "hidden" }}>
        <View style={s.header}>
          <Text style={s.title} accessibilityRole="header">
            {TITLES[tab]}
          </Text>
          <View style={s.icons}>
            <Tap
              style={s.ib}
              onPress={() => (searching ? closeSearch() : setSearching(true))}
              accessibilityLabel={searching ? "Close search" : "Search"}
            >
              <Ionicons
                name={searching ? "close" : "search"}
                size={24}
                color="#fff"
              />
            </Tap>
            <Tap
              style={s.ib}
              onPress={(e) => setPop({ kind: "menu", y: e.nativeEvent.pageY })}
              accessibilityLabel="More"
            >
              <Ionicons name="ellipsis-vertical" size={24} color="#fff" />
            </Tap>
          </View>
        </View>
      </Animated.View>

      {searching && (
        <View style={[s.sf, panel && !!query.trim() && s.sfOpen]}>
          <Ionicons name="search" size={20} color="#a3a3ab" />
          <TextInput
            style={s.sfInput}
            placeholder="Search songs and artists"
            placeholderTextColor="#8a8a93"
            value={query}
            autoFocus
            returnKeyType="search"
            onFocus={() => setPanel(true)}
            onChangeText={(t) => {
              setQuery(t);
              setPanel(true);
            }}
          />
          {!!query && (
            <Tap
              style={s.ib}
              onPress={() => {
                setQuery("");
                setPanel(false);
              }}
              accessibilityLabel="Clear search"
            >
              <Ionicons name="close-circle" size={20} color="#d8d8de" />
            </Tap>
          )}
        </View>
      )}

      <Animated.View style={{ height: hB, opacity: hO, overflow: "hidden" }}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={s.tabs}
          contentContainerStyle={s.tabsIn}
        >
          {TABS.map(([t, label]) => (
            <Tap
              key={t}
              onPress={() => openTab(t)}
              style={[s.tab, tab === t && s.tabOn]}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === t }}
            >
              <Text style={[s.tabT, tab === t && { color: T.on }]}>
                {label}
              </Text>
            </Tap>
          ))}
        </ScrollView>
      </Animated.View>

      <View style={s.card} accessibilityElementsHidden={false}>
        {!loaded ? (
          <View accessibilityLabel="Loading your library">{skeleton}</View>
        ) : showCollections ? (
          <FlatList
            data={collections}
            keyExtractor={(c: any) => c.key}
            onScroll={onScroll}
            scrollEventThrottle={16}
            ListHeaderComponent={
              <View style={s.lh}>
                <Text style={s.cnt}>
                  {collections.length}{" "}
                  {tab === "playlists"
                    ? collections.length === 1
                      ? "playlist"
                      : "playlists"
                    : collections.length === 1
                      ? "artist"
                      : "artists"}
                </Text>
              </View>
            }
            ListEmptyComponent={
              tab === "artists" ? (
                <Text style={s.emptyT}>No artists yet. Add songs first.</Text>
              ) : undefined
            }
            ListFooterComponent={
              tab === "playlists" ? (
                <Tap
                  style={[s.row, { paddingLeft: 18 }]}
                  onPress={() => newPlaylist()}
                  accessibilityLabel="Add playlist"
                >
                  <View style={s.addTile}>
                    <Ionicons name="add" size={24} color="#fff" />
                  </View>
                  <Text style={s.nm}>Add playlist</Text>
                </Tap>
              ) : undefined
            }
            renderItem={({ item }: any) => (
              <Tap
                style={s.row}
                onPress={() => {
                  setGroup({
                    kind: tab === "playlists" ? "playlist" : "artist",
                    key: item.key,
                  });
                  setHidden(false);
                }}
              >
                <View style={[s.tile, { backgroundColor: T.tints[1] }]}>
                  <Ionicons
                    name={tab === "playlists" ? "list" : "person"}
                    size={22}
                    color="#fff"
                  />
                </View>
                <View style={s.tx}>
                  <Text style={s.nm} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text style={s.ar}>
                    {item.count} {item.count === 1 ? "song" : "songs"}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color="#a3a3ab" />
              </Tap>
            )}
          />
        ) : (
          <>
            <FlatList
              ref={listRef}
              data={visible}
              keyExtractor={(x: Song) => x.id}
              onScroll={onScroll}
              scrollEventThrottle={16}
              getItemLayout={(_, i) => ({
                length: ROW_H,
                offset: headH + ROW_H * i,
                index: i,
              })}
              ListHeaderComponent={songs.length ? listHeader : undefined}
              ListEmptyComponent={emptyList}
              renderItem={renderSong}
            />
            {railOn && (
              <View
                style={s.rail}
                onLayout={(e) =>
                  (railInfo.current.h = e.nativeEvent.layout.height || 1)
                }
                {...railPan.panHandlers}
                accessibilityLabel="Jump to letter"
              >
                <View
                  pointerEvents="none"
                  style={{
                    flex: 1,
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  {LET.map((c) => (
                    <Text
                      key={c}
                      style={[
                        s.railT,
                        firstIdx[c] !== undefined && { color: "#fff" },
                        c === letter && { color: T.text },
                      ]}
                    >
                      {c}
                    </Text>
                  ))}
                </View>
              </View>
            )}
            {!!letter && (
              <View pointerEvents="none" style={s.bubble}>
                <Text style={s.bubbleT}>{letter}</Text>
              </View>
            )}
          </>
        )}
      </View>

      {songs.length === 0 && loaded ? (
        <View style={[s.mini, { marginBottom: miniBottom }]}>
          <View
            style={[
              s.tile,
              {
                width: 44,
                height: 44,
                borderRadius: 22,
                backgroundColor: "#2a2a2e",
              },
            ]}
          >
            <Ionicons name="musical-note" size={20} color="#fff" />
          </View>
          <View style={s.tx}>
            <Text style={s.nm}>No songs yet</Text>
            <Text style={s.ar}>Add music to start</Text>
          </View>
          <Tap
            style={[s.btn, s.btnFill, { paddingHorizontal: 14 }]}
            onPress={() => setSheet({ kind: "add" })}
          >
            <Text style={[s.btnT, { color: T.on }]}>Add music</Text>
          </Tap>
        </View>
      ) : (
        <View style={[s.mini, { marginBottom: miniBottom }]}>
          <Tap
            style={s.miniLeft}
            onPress={() => current && setFull(true)}
            accessibilityLabel={
              current ? `Open player for ${current.name}` : "Nothing playing"
            }
          >
            {current ? (
              tile(current, 44, true)
            ) : (
              <View
                style={[
                  s.tile,
                  {
                    width: 44,
                    height: 44,
                    borderRadius: 22,
                    backgroundColor: "#2a2a2e",
                  },
                ]}
              >
                <Ionicons name="musical-note" size={20} color="#fff" />
              </View>
            )}
            <View style={s.tx}>
              <Text style={[s.nm, { fontSize: 15 }]} numberOfLines={1}>
                {current ? current.name : "Nothing playing"}
              </Text>
              {!!current && (
                <Text style={s.ar} numberOfLines={1}>
                  {current.artist}
                </Text>
              )}
            </View>
          </Tap>
          <Tap
            style={s.ib}
            onPress={() => stepBy(-1)}
            accessibilityLabel="Previous song"
          >
            <Ionicons name="play-skip-back" size={26} color="#fff" />
          </Tap>
          <Tap
            style={s.ib}
            onPress={toggle}
            accessibilityLabel={status.playing ? "Pause" : "Play"}
          >
            <Ionicons
              name={status.playing ? "pause" : "play"}
              size={30}
              color="#fff"
            />
          </Tap>
          <Tap
            style={s.ib}
            onPress={() => stepBy(1)}
            accessibilityLabel="Next song"
          >
            <Ionicons name="play-skip-forward" size={26} color="#fff" />
          </Tap>
          {!!current && (
            <View
              pointerEvents="none"
              style={[
                s.prog,
                {
                  width: `${(dur ? Math.min(status.currentTime / dur, 1) : 0) * 90}%`,
                },
              ]}
            />
          )}
        </View>
      )}

      {/* بحث: القائمة بتتمدد لتحت، واللمس بره بيقفلها */}
      {searching && panel && !!query.trim() && (
        <>
          <Pressable
            style={s.scrim}
            onPress={() => {
              setPanel(false);
              Keyboard.dismiss();
            }}
            accessibilityLabel="Close search results"
          />
          <View style={[s.sres, { top: insets.top + H_HEAD + H_SEARCH }]}>
            {results.length ? (
              <>
                <Text style={s.rc}>
                  {results.length} {results.length === 1 ? "song" : "songs"}
                </Text>
                <ScrollView
                  style={{ maxHeight: 330 }}
                  keyboardShouldPersistTaps="handled"
                >
                  {results.map((x) => (
                    <Tap
                      key={x.id}
                      style={s.srow}
                      onPress={() => {
                        app.play(x, results);
                        setPanel(false);
                        Keyboard.dismiss();
                      }}
                    >
                      {tile(x, 40)}
                      <View style={s.tx}>
                        <Text style={s.nm} numberOfLines={1}>
                          {x.name}
                        </Text>
                        <Text style={s.ar} numberOfLines={1}>
                          {x.artist}
                        </Text>
                      </View>
                    </Tap>
                  ))}
                </ScrollView>
              </>
            ) : (
              <View style={{ padding: 18, alignItems: "center", gap: 8 }}>
                <Text style={s.nm}>No songs match “{query.trim()}”</Text>
                <Text style={[s.ar, { textAlign: "center" }]}>
                  Check the spelling, or search by artist name.
                </Text>
                <Tap
                  style={[s.btn, s.btnOutline, { marginTop: 6 }]}
                  onPress={() => {
                    setQuery("");
                    setPanel(false);
                  }}
                >
                  <Text style={s.btnT}>Clear search</Text>
                </Tap>
              </View>
            )}
          </View>
        </>
      )}

      {/* القوائم الصغيرة (بوب) */}
      {!!pop && (
        <>
          <Pressable
            style={s.scrimPop}
            onPress={() => setPop(null)}
            accessibilityLabel="Close menu"
          />
          {pop.kind === "song" &&
            pop.song &&
            (() => {
              const x = pop.song!;
              const inPl = group?.kind === "playlist" && group_;
              return (
                <View
                  style={[s.pop, { top: popTop(pop.y, 290), right: 44 }]}
                  accessibilityViewIsModal
                >
                  {opt("list-outline", "Add to playlist", () => {
                    setPop(null);
                    setSheet({ kind: "addto", song: x });
                  })}
                  {opt(
                    favs.includes(x.id)
                      ? "heart-dislike-outline"
                      : "heart-outline",
                    favs.includes(x.id)
                      ? "Remove from favorites"
                      : "Add to favorites",
                    () => {
                      app.toggleFav(x.id);
                      setPop(null);
                    },
                  )}
                  {opt("share-outline", "Share", () => {
                    setPop(null);
                    setTimeout(() => Share.share({ url: uriOf(x) }), 300);
                  })}
                  {opt("information-circle-outline", "Details", () => {
                    setPop(null);
                    setTimeout(() => details(x), 300);
                  })}
                  {inPl &&
                    opt(
                      "remove-circle-outline",
                      "Remove from this playlist",
                      () => {
                        app.removeFromPlaylist(group_.id, x);
                        setPop(null);
                      },
                    )}
                  <View style={s.sep} />
                  {opt(
                    "trash-outline",
                    "Remove from library",
                    () => {
                      app.removeSong(x);
                      setPop(null);
                    },
                    true,
                  )}
                </View>
              );
            })()}
          {pop.kind === "menu" && (
            <View
              style={[s.pop, { top: insets.top + 56, right: 12 }]}
              accessibilityViewIsModal
            >
              {opt("add-circle-outline", "Add music", () => {
                setPop(null);
                setSheet({ kind: "add" });
              })}
              {opt("settings-outline", "Settings", () => {
                setPop(null);
                router.push("/settings" as any);
              })}
            </View>
          )}
          {pop.kind === "playlist" && group_ && (
            <View
              style={[s.pop, { top: popTop(pop.y, 120), right: 12 }]}
              accessibilityViewIsModal
            >
              {opt("create-outline", "Rename playlist", () => {
                setPop(null);
                setTimeout(
                  () =>
                    ask("Rename playlist", group_.name, (n) =>
                      app.renamePlaylist(group_.id, n),
                    ),
                  300,
                );
              })}
              {opt("add-circle-outline", "Add songs", () => {
                setPop(null);
                setPicker({ plId: group_.id, source: "tracks", sel: [] });
              })}
              <View style={s.sep} />
              {opt(
                "trash-outline",
                "Delete playlist",
                () => {
                  app.deletePlaylist(group_.id);
                  setGroup(null);
                  setPop(null);
                },
                true,
              )}
            </View>
          )}
        </>
      )}

      {/* رسالة Undo فوق الكبسولة */}
      {!!toast && (
        <View
          style={[s.toast, { bottom: miniBottom + 74 }]}
          accessibilityLiveRegion="polite"
          accessibilityRole="alert"
        >
          <Text style={s.toastT}>{toast.message}</Text>
          {toast.undo && (
            <Tap style={s.undo} onPress={toast.undo}>
              <Text style={s.undoT}>Undo</Text>
            </Tap>
          )}
          <Tap
            style={s.ib}
            onPress={app.flushToast}
            accessibilityLabel="Dismiss message"
          >
            <Ionicons name="close" size={20} color="#d8d8de" />
          </Tap>
        </View>
      )}

      {/* شاشة التشغيل */}
      <Animated.View
        pointerEvents={full ? "auto" : "none"}
        style={[
          s.full,
          {
            paddingTop: insets.top + 4,
            paddingBottom: insets.bottom + 16,
            transform: [{ translateY }],
          },
        ]}
      >
        <View style={s.fullTop}>
          <View style={{ flexDirection: "row" }}>
            <Tap
              style={s.ib}
              onPress={() => setFull(false)}
              accessibilityLabel="Close player"
            >
              <Ionicons name="chevron-down" size={30} color="#fff" />
            </Tap>
            <Tap
              style={s.ib}
              onPress={() =>
                current && setSheet({ kind: "addto", song: current })
              }
              accessibilityLabel="Add to playlist"
            >
              <Ionicons name="list" size={26} color="#fff" />
            </Tap>
          </View>
          <Text style={s.fullLabel}>Now playing</Text>
          <Tap
            style={s.ib}
            onPress={(e) =>
              current &&
              setPop({ kind: "song", song: current, y: e.nativeEvent.pageY })
            }
            accessibilityLabel="Song options"
          >
            <Ionicons name="ellipsis-vertical" size={24} color="#fff" />
          </Tap>
        </View>
        <View
          style={[
            s.cover,
            {
              backgroundColor: current
                ? T.tints[hash(current.name) % 3]
                : T.deep,
              overflow: "hidden",
            },
          ]}
        >
          {current?.art ? (
            <Image
              source={{ uri: artUri(current) }}
              style={{ width: 280, height: 280 }}
            />
          ) : (
            <Text style={s.coverT}>
              {current ? [...current.name.trim()][0]?.toUpperCase() : "♪"}
            </Text>
          )}
        </View>
        <Text style={s.fullTitle} numberOfLines={1}>
          {current?.name ?? "Nothing playing"}
        </Text>
        <Text style={s.fullArtist} numberOfLines={1}>
          {current?.artist ?? ""}
        </Text>
        <View
          style={s.barTouch}
          accessible
          accessibilityRole="adjustable"
          accessibilityLabel="Song position"
          accessibilityValue={{
            text: `${fmt(status.currentTime)} of ${fmt(dur)}`,
          }}
          accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
          onAccessibilityAction={(e) =>
            app.seekTo(
              Math.max(
                0,
                Math.min(
                  dur,
                  status.currentTime +
                    (e.nativeEvent.actionName === "increment" ? 10 : -10),
                ),
              ),
            )
          }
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
          <Tap
            style={s.ctl}
            onPress={() => app.setShuffle(!shuffle)}
            accessibilityLabel={`Shuffle, ${shuffle ? "on" : "off"}`}
          >
            <Ionicons
              name="shuffle"
              size={28}
              color={shuffle ? T.text : "#fff"}
            />
            {shuffle && <View style={s.dot} />}
          </Tap>
          <Tap
            style={s.ctl}
            onPress={() => stepBy(-1)}
            accessibilityLabel="Previous song"
          >
            <Ionicons name="play-skip-back" size={34} color="#fff" />
          </Tap>
          <Tap
            style={s.bigPlay}
            onPress={toggle}
            accessibilityLabel={status.playing ? "Pause" : "Play"}
          >
            <Ionicons
              name={status.playing ? "pause" : "play"}
              size={36}
              color={T.on}
            />
          </Tap>
          <Tap
            style={s.ctl}
            onPress={() => stepBy(1)}
            accessibilityLabel="Next song"
          >
            <Ionicons name="play-skip-forward" size={34} color="#fff" />
          </Tap>
          <Tap
            style={s.ctl}
            onPress={cycleRepeat}
            accessibilityLabel={`Repeat, ${repeat}`}
          >
            <Ionicons
              name={repeat === "one" ? "repeat" : "repeat"}
              size={28}
              color={repeat === "off" ? "#fff" : T.text}
            />
            {repeat !== "off" && <View style={s.dot} />}
            {repeat === "one" && <Text style={s.one}>1</Text>}
          </Tap>
        </View>
        <Tap
          style={[s.btn, s.btnOutline, { alignSelf: "center", marginTop: 18 }]}
          onPress={() => setSheet({ kind: "speed" })}
          accessibilityLabel={`Playback speed ${speed}x`}
        >
          <Ionicons name="speedometer-outline" size={18} color="#fff" />
          <Text style={s.btnT}>
            Speed {speed.toFixed(2).replace(/0$/, "")}x
          </Text>
        </Tap>
      </Animated.View>

      {/* النوافذ السفلية */}
      <Modal
        transparent
        animationType="fade"
        visible={!!sheet}
        onRequestClose={() => setSheet(null)}
      >
        <Pressable
          style={s.backdrop}
          onPress={() => setSheet(null)}
          accessibilityLabel="Close"
        >
          <Pressable
            style={[s.sheet, { paddingBottom: insets.bottom + 24 }]}
            onPress={() => {}}
          >
            <View style={s.grab} />
            {sheet?.kind === "add" && (
              <>
                <Text style={s.sheetT}>Add music</Text>
                <Text style={s.sheetSub}>
                  Songs are copied into the app, so they stay after you close
                  it.
                </Text>
                {[
                  [
                    "folder-open-outline",
                    "From Files",
                    "Audio files stored on this iPhone",
                  ],
                  [
                    "cloud-outline",
                    "From Google Drive or iCloud",
                    "Pick a file from your cloud storage",
                  ],
                ].map(([ic, t, sub]) => (
                  <Tap
                    key={t}
                    style={s.op2}
                    onPress={() => {
                      setSheet(null);
                      setTimeout(app.pickMusic, 350);
                    }}
                  >
                    <Ionicons name={ic as any} size={24} color="#fff" />
                    <View style={s.tx}>
                      <Text style={s.nm}>{t}</Text>
                      <Text style={s.ar}>{sub}</Text>
                    </View>
                  </Tap>
                ))}
                <Tap
                  style={s.op2}
                  onPress={() => {
                    setSheet(null);
                    setTimeout(
                      () =>
                        Alert.alert(
                          "AirDrop, ShareIt or Bluetooth",
                          "Send the songs to your iPhone first. They arrive in the Files app, then tap “Open Files” to pick them.",
                          [
                            { text: "Cancel", style: "cancel" },
                            { text: "Open Files", onPress: app.pickMusic },
                          ],
                        ),
                      350,
                    );
                  }}
                >
                  <Ionicons
                    name="share-social-outline"
                    size={24}
                    color="#fff"
                  />
                  <View style={s.tx}>
                    <Text style={s.nm}>From AirDrop, ShareIt or Bluetooth</Text>
                    <Text style={s.ar}>
                      Receive the songs first, then pick them from Files
                    </Text>
                  </View>
                </Tap>
              </>
            )}
            {sheet?.kind === "addto" && sheet.song && (
              <>
                <Text style={s.sheetT}>Add to playlist</Text>
                {playlists.map((p: any) =>
                  opt("list", p.name, () => {
                    app.addToPlaylist(p.id, [sheet.song!.id]);
                    setSheet(null);
                  }),
                )}
                {opt("add", "New playlist", () => {
                  const x = sheet.song;
                  setSheet(null);
                  setTimeout(() => newPlaylist(x), 350);
                })}
              </>
            )}
            {sheet?.kind === "sort" && (
              <>
                <Text style={s.sheetT}>Sort songs</Text>
                {SORTS.map(([k, label]) => (
                  <Tap
                    key={k}
                    style={s.item}
                    onPress={() => {
                      app.setSortKey(k);
                      setSheet(null);
                    }}
                    accessibilityState={{ selected: sortKey === k }}
                  >
                    <Ionicons
                      name={
                        sortKey === k ? "radio-button-on" : "radio-button-off"
                      }
                      size={22}
                      color={sortKey === k ? T.text : "#a3a3ab"}
                    />
                    <Text style={s.itemText}>{label}</Text>
                  </Tap>
                ))}
              </>
            )}
            {sheet?.kind === "speed" && (
              <>
                <Text style={s.sheetT}>Playback speed</Text>
                <View style={{ paddingHorizontal: 8, paddingTop: 10 }}>
                  <Slider
                    value={speed}
                    min={0.5}
                    max={2}
                    color={T.accent}
                    label="Playback speed"
                    format={(v) => `${v.toFixed(2)}x`}
                    onChange={(v) => app.chooseSpeed(Math.round(v * 20) / 20)}
                  />
                  <View style={s.ticks}>
                    {["0.5x", "1x", "1.5x", "2x"].map((t) => (
                      <Text key={t} style={s.tick}>
                        {t}
                      </Text>
                    ))}
                  </View>
                </View>
              </>
            )}
          </Pressable>
        </Pressable>
      </Modal>

      {/* اسم البلاي ليست */}
      <Modal
        transparent
        animationType="fade"
        visible={!!prompt}
        onRequestClose={() => setPrompt(null)}
      >
        <Pressable
          style={[s.backdrop, { justifyContent: "center", padding: 24 }]}
          onPress={() => setPrompt(null)}
        >
          <Pressable style={s.dialog} onPress={() => {}}>
            <Text style={s.sheetT}>{prompt?.title}</Text>
            <TextInput
              style={s.dialogIn}
              autoFocus
              defaultValue={prompt?.value}
              placeholder="Playlist name"
              placeholderTextColor="#8a8a93"
              onChangeText={(t) => prompt && (prompt.value = t)}
              onSubmitEditing={() => {
                const v = prompt?.value.trim();
                if (v) {
                  prompt?.onSubmit(v);
                  setPrompt(null);
                }
              }}
            />
            <View
              style={{
                flexDirection: "row",
                justifyContent: "flex-end",
                gap: 10,
                marginTop: 14,
              }}
            >
              <Tap
                style={[s.btn, s.btnOutline]}
                onPress={() => setPrompt(null)}
              >
                <Text style={s.btnT}>Cancel</Text>
              </Tap>
              <Tap
                style={[s.btn, s.btnFill]}
                onPress={() => {
                  const v = prompt?.value.trim();
                  if (v) {
                    prompt?.onSubmit(v);
                    setPrompt(null);
                  }
                }}
              >
                <Text style={[s.btnT, { color: T.on }]}>Save</Text>
              </Tap>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* إضافة أغاني لبلاي ليست */}
      <Modal
        visible={!!picker}
        animationType="slide"
        onRequestClose={closePicker}
      >
        <View style={[s.modalRoot, { paddingTop: insets.top }]}>
          <View style={s.header}>
            <Tap style={s.ib} onPress={closePicker} accessibilityLabel="Close">
              <Ionicons name="close" size={26} color="#fff" />
            </Tap>
            <Text
              style={[s.title, { fontSize: 22, flex: 1 }]}
              numberOfLines={1}
            >
              Add songs to {target?.name}
            </Text>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={s.tabs}
            contentContainerStyle={s.tabsIn}
          >
            {[
              { id: "tracks", name: "Tracks" },
              ...playlists.filter((p: any) => p.id !== picker?.plId),
            ].map((src: any) => (
              <Tap
                key={src.id}
                onPress={() =>
                  picker && setPicker({ ...picker, source: src.id })
                }
                style={[s.tab, picker?.source === src.id && s.tabOn]}
                accessibilityState={{ selected: picker?.source === src.id }}
              >
                <Text
                  style={[s.tabT, picker?.source === src.id && { color: T.on }]}
                >
                  {src.name}
                </Text>
              </Tap>
            ))}
          </ScrollView>
          <FlatList
            data={pickable}
            keyExtractor={(x: Song) => x.id}
            contentContainerStyle={{ paddingBottom: 120 }}
            ListEmptyComponent={
              <Text style={s.emptyT}>No more songs to add from here.</Text>
            }
            renderItem={({ item }) => {
              const on = !!picker?.sel.includes(item.id);
              return (
                <Tap
                  style={s.row}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  onPress={() =>
                    picker &&
                    setPicker({
                      ...picker,
                      sel: on
                        ? picker.sel.filter((i) => i !== item.id)
                        : [...picker.sel, item.id],
                    })
                  }
                >
                  {tile(item)}
                  <View style={s.tx}>
                    <Text style={s.nm} numberOfLines={1}>
                      {item.name}
                    </Text>
                    <Text style={s.ar} numberOfLines={1}>
                      {item.artist}
                    </Text>
                  </View>
                  <View
                    style={[
                      s.cb,
                      on && { backgroundColor: T.fill, borderColor: T.fill },
                    ]}
                  >
                    {on && <Ionicons name="checkmark" size={16} color={T.on} />}
                  </View>
                </Tap>
              );
            }}
          />
          <View style={[s.bottomBar, { paddingBottom: insets.bottom + 12 }]}>
            <Tap
              style={[
                s.btn,
                s.btnFill,
                { width: "100%" },
                !picker?.sel.length && { opacity: 0.45 },
              ]}
              disabled={!picker?.sel.length}
              onPress={() => {
                if (picker) {
                  app.addToPlaylist(picker.plId, picker.sel);
                  setPicker(null);
                }
              }}
            >
              <Text style={[s.btnT, { color: T.on }]}>
                {picker?.sel.length
                  ? `Add ${picker.sel.length} ${picker.sel.length === 1 ? "song" : "songs"}`
                  : "Select songs to add"}
              </Text>
            </Tap>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const makeStyles = (T: Theme) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: T.base },
    modalRoot: { flex: 1, backgroundColor: "#000" },
    header: {
      height: H_HEAD,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingLeft: 20,
      paddingRight: 8,
    },
    title: {
      color: "#fff",
      fontSize: 30,
      fontWeight: "800",
      letterSpacing: -0.6,
    },
    icons: { flexDirection: "row" },
    ib: {
      width: 44,
      height: 44,
      alignItems: "center",
      justifyContent: "center",
    },
    sf: {
      zIndex: 6,
      height: H_SEARCH - 8,
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      marginHorizontal: 16,
      marginTop: 4,
      marginBottom: 4,
      paddingLeft: 14,
      paddingRight: 4,
      backgroundColor: "#161618",
      borderWidth: 1,
      borderColor: "#2a2a2e",
      borderRadius: 14,
    },
    sfOpen: {
      borderBottomLeftRadius: 0,
      borderBottomRightRadius: 0,
      borderBottomColor: "transparent",
    },
    sfInput: { flex: 1, color: "#fff", fontSize: 16, height: 44 },
    tabs: { flexGrow: 0 },
    tabsIn: { gap: 8, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 4 },
    tab: {
      height: 40,
      paddingHorizontal: 14,
      borderRadius: 20,
      backgroundColor: "#161618",
      borderWidth: 1,
      borderColor: "#2a2a2e",
      justifyContent: "center",
      shadowColor: "#000",
      shadowOpacity: 0.6,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 3 },
    },
    tabOn: {
      backgroundColor: T.fill,
      borderColor: T.fill,
      shadowColor: T.fill,
      shadowOpacity: 0.45,
      shadowRadius: 14,
    },
    tabT: { color: "#b4b4bb", fontSize: 14, fontWeight: "600" },
    card: {
      flex: 1,
      backgroundColor: T.panel,
      marginTop: 8,
      marginHorizontal: 12,
      marginBottom: 12,
      borderRadius: 26,
      overflow: "hidden",
    },
    lh: {
      height: 50,
      flexDirection: "row",
      alignItems: "center",
      paddingTop: 6,
      paddingLeft: 18,
      paddingRight: 8,
    },
    cnt: { flex: 1, color: "#a3a3ab", fontSize: 13 },
    srt: {
      height: 44,
      paddingHorizontal: 10,
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },
    srtT: { color: "#e4e4e8", fontSize: 13, fontWeight: "600" },
    acts: {
      height: 54,
      flexDirection: "row",
      gap: 10,
      paddingHorizontal: 14,
      paddingTop: 2,
    },
    btn: {
      height: 44,
      paddingHorizontal: 18,
      borderRadius: 22,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
    },
    btnFill: { backgroundColor: T.fill, flex: 0 },
    btnOutline: { borderWidth: 1, borderColor: "#3a3a40" },
    btnT: { color: "#fff", fontSize: 15, fontWeight: "700" },
    btnGhost: {
      height: 44,
      paddingHorizontal: 14,
      borderRadius: 22,
      borderWidth: 1,
      borderColor: "#3a3a40",
      alignItems: "center",
      justifyContent: "center",
    },
    btnGhostT: { color: "#ff8a94", fontSize: 14, fontWeight: "700" },
    groupBar: {
      height: 62,
      flexDirection: "row",
      alignItems: "center",
      paddingLeft: 8,
      paddingRight: 8,
      paddingTop: 6,
    },
    groupT: { color: "#fff", fontSize: 18, fontWeight: "800" },
    row: {
      height: ROW_H,
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      paddingLeft: 14,
      paddingRight: 4,
    },
    tx: { flex: 1, minWidth: 0 },
    tile: {
      width: 48,
      height: 48,
      borderRadius: 12,
      alignItems: "center",
      justifyContent: "center",
      marginRight: 4,
    },
    tileT: { color: "#fff", fontWeight: "800" },
    nm: { color: "#fff", fontSize: 16, fontWeight: "600" },
    ar: { color: "#a3a3ab", fontSize: 13, marginTop: 2 },
    dur: { color: "#a3a3ab", fontSize: 13, width: 38, textAlign: "right" },
    addTile: {
      width: 48,
      height: 48,
      borderRadius: 12,
      borderWidth: 2,
      borderColor: "#8a8378",
      alignItems: "center",
      justifyContent: "center",
      marginRight: 14,
    },
    sk1: {
      width: "60%",
      height: 14,
      borderRadius: 7,
      backgroundColor: "#1c1c1f",
    },
    sk2: {
      width: "35%",
      height: 11,
      borderRadius: 6,
      backgroundColor: "#1c1c1f",
      marginTop: 8,
    },
    empty: {
      alignItems: "center",
      paddingTop: 56,
      paddingHorizontal: 28,
      gap: 10,
    },
    emptyT: {
      color: "#a3a3ab",
      textAlign: "center",
      marginTop: 40,
      paddingHorizontal: 20,
    },
    ring: {
      width: 84,
      height: 84,
      borderRadius: 42,
      borderWidth: 2,
      borderColor: "#2a2a2e",
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 8,
    },
    h2: { color: "#fff", fontSize: 22, fontWeight: "800", textAlign: "center" },
    p: {
      color: "#a3a3ab",
      fontSize: 15,
      lineHeight: 22,
      textAlign: "center",
      marginBottom: 8,
    },
    rail: { position: "absolute", right: 3, top: 108, bottom: 8, width: 22 },
    railT: { color: "#8a8a93", fontSize: 10.5, fontWeight: "700" },
    bubble: {
      position: "absolute",
      right: 40,
      top: "40%",
      width: 64,
      height: 64,
      borderRadius: 32,
      backgroundColor: T.fill,
      alignItems: "center",
      justifyContent: "center",
    },
    bubbleT: { color: T.on, fontSize: 30, fontWeight: "800" },
    mini: {
      flexDirection: "row",
      alignItems: "center",
      gap: 2,
      marginHorizontal: 12,
      paddingVertical: 8,
      paddingLeft: 8,
      paddingRight: 6,
      backgroundColor: "#1a1a1c",
      borderWidth: 1,
      borderColor: "#2a2a2e",
      borderRadius: 30,
      shadowColor: "#000",
      shadowOpacity: 0.7,
      shadowRadius: 12,
      shadowOffset: { width: 0, height: 8 },
      overflow: "hidden",
    },
    miniLeft: {
      flex: 1,
      minHeight: 44,
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },
    prog: {
      position: "absolute",
      left: 18,
      bottom: 0,
      height: 3,
      borderRadius: 2,
      backgroundColor: T.text,
    },
    scrim: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      zIndex: 5,
    },
    scrimPop: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      zIndex: 30,
      backgroundColor: "rgba(0,0,0,0.35)",
    },
    sres: {
      position: "absolute",
      left: 16,
      right: 16,
      zIndex: 6,
      backgroundColor: "#161618",
      borderWidth: 1,
      borderTopWidth: 0,
      borderColor: "#2a2a2e",
      borderBottomLeftRadius: 18,
      borderBottomRightRadius: 18,
      paddingBottom: 6,
    },
    rc: {
      color: "#a3a3ab",
      fontSize: 13,
      paddingHorizontal: 16,
      paddingVertical: 8,
    },
    srow: {
      height: 56,
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      paddingHorizontal: 12,
    },
    pop: {
      position: "absolute",
      zIndex: 31,
      width: 236,
      backgroundColor: "#1a1a1c",
      borderRadius: 16,
      borderWidth: 1,
      borderColor: "#2a2a2e",
      padding: 6,
      shadowColor: "#000",
      shadowOpacity: 0.8,
      shadowRadius: 20,
      shadowOffset: { width: 0, height: 10 },
    },
    item: {
      minHeight: 48,
      flexDirection: "row",
      alignItems: "center",
      gap: 14,
      paddingHorizontal: 10,
    },
    itemText: { color: "#fff", fontSize: 16 },
    sep: {
      height: 1,
      backgroundColor: "#2a2a2e",
      marginVertical: 6,
      marginHorizontal: 8,
    },
    toast: {
      position: "absolute",
      left: 12,
      right: 12,
      zIndex: 25,
      minHeight: 56,
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: "#2a2a2e",
      borderRadius: 18,
      paddingLeft: 16,
      paddingRight: 2,
    },
    toastT: { flex: 1, color: "#fff", fontSize: 14, lineHeight: 19 },
    undo: { height: 44, paddingHorizontal: 12, justifyContent: "center" },
    undoT: { color: "#ff8a94", fontSize: 15, fontWeight: "700" },
    full: {
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      zIndex: 20,
      backgroundColor: T.screen,
      paddingHorizontal: 24,
    },
    fullTop: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
    },
    fullLabel: { color: "#a3a3ab", fontSize: 14 },
    cover: {
      alignSelf: "center",
      width: 280,
      height: 280,
      borderRadius: 32,
      alignItems: "center",
      justifyContent: "center",
      marginTop: 22,
    },
    coverT: { color: "#fff", fontSize: 120, fontWeight: "800" },
    fullTitle: {
      color: "#fff",
      fontSize: 24,
      fontWeight: "800",
      textAlign: "center",
      marginTop: 22,
    },
    fullArtist: {
      color: "#a3a3ab",
      fontSize: 16,
      textAlign: "center",
      marginTop: 4,
    },
    barTouch: { height: 44, justifyContent: "center", marginTop: 14 },
    barBg: {
      height: 5,
      borderRadius: 3,
      backgroundColor: "#2e2e33",
      overflow: "hidden",
    },
    barFill: { height: 5, backgroundColor: T.text },
    thumb: {
      position: "absolute",
      width: 16,
      height: 16,
      borderRadius: 8,
      backgroundColor: "#fff",
      marginLeft: -8,
      top: 14,
    },
    timeRow: { flexDirection: "row", justifyContent: "space-between" },
    time: { color: "#a3a3ab", fontSize: 12 },
    controls: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginTop: 16,
    },
    ctl: {
      width: 48,
      height: 48,
      alignItems: "center",
      justifyContent: "center",
    },
    dot: {
      position: "absolute",
      bottom: 2,
      width: 5,
      height: 5,
      borderRadius: 3,
      backgroundColor: T.text,
    },
    one: {
      position: "absolute",
      top: 12,
      fontSize: 9,
      fontWeight: "800",
      color: T.text,
    },
    bigPlay: {
      width: 76,
      height: 76,
      borderRadius: 38,
      backgroundColor: T.fill,
      alignItems: "center",
      justifyContent: "center",
    },
    backdrop: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.66)",
      justifyContent: "flex-end",
    },
    sheet: {
      backgroundColor: "#1a1a1c",
      borderTopLeftRadius: 26,
      borderTopRightRadius: 26,
      paddingTop: 10,
      paddingHorizontal: 12,
    },
    grab: {
      width: 36,
      height: 4,
      borderRadius: 2,
      backgroundColor: "#4a4a52",
      alignSelf: "center",
      marginBottom: 12,
    },
    sheetT: {
      color: "#fff",
      fontSize: 20,
      fontWeight: "800",
      paddingHorizontal: 8,
      paddingBottom: 4,
    },
    sheetSub: {
      color: "#a3a3ab",
      fontSize: 14,
      lineHeight: 20,
      paddingHorizontal: 8,
      paddingBottom: 8,
    },
    op2: {
      minHeight: 64,
      flexDirection: "row",
      alignItems: "center",
      gap: 16,
      paddingHorizontal: 8,
    },
    ticks: { flexDirection: "row", justifyContent: "space-between" },
    tick: { color: "#a3a3ab", fontSize: 12 },
    dialog: { backgroundColor: "#1a1a1c", borderRadius: 22, padding: 18 },
    dialogIn: {
      marginTop: 10,
      height: 48,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: "#3a3a40",
      color: "#fff",
      fontSize: 16,
      paddingHorizontal: 14,
    },
    cb: {
      width: 26,
      height: 26,
      borderRadius: 8,
      borderWidth: 2,
      borderColor: "#5a5a62",
      alignItems: "center",
      justifyContent: "center",
      marginRight: 10,
    },
    bottomBar: {
      position: "absolute",
      left: 0,
      right: 0,
      bottom: 0,
      paddingTop: 12,
      paddingHorizontal: 16,
      backgroundColor: "#000",
      borderTopWidth: 1,
      borderTopColor: "#1f1f23",
    },
  });
