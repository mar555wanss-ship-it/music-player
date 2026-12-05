import {
  createAudioPlayer,
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
} from "expo-audio";
import * as DocumentPicker from "expo-document-picker";
import { Directory, File, Paths } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import {
  ReactNode,
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { AccessibilityInfo, Alert } from "react-native";
import { readTags } from "./id3";
import { hex2rgb, makeTheme } from "./theme";
import { hap } from "./ui";

// expo-media-control بيشتغل في النسخة المثبتة (IPA) بس، مش في Expo Go
let MC: any = null;
try {
  MC = require("expo-media-control");
} catch {}

export type Song = {
  id: string;
  file: string;
  name: string;
  artist: string;
  dur?: number;
  art?: string;
  artChecked?: boolean;
};
export type Bg = { file: string; blur: number; bright: number; match: boolean };
export type Playlist = { id: string; name: string; songIds: string[] };
export type Repeat = "off" | "all" | "one";
export type SortKey = "title" | "artist" | "recent";
export type Toast = { id: number; message: string; undo?: () => void };

// الأغاني بتتنسخ لفولدر دائم عشان تفضل موجودة بعد ما تقفل التطبيق
// بنعمل الفولدر والملف عند أول استخدام (مش وقت تحميل الملف)، عشان أداة البناء ما تحاولش تنفّذهم
let _dir: Directory | undefined;
let _lib: File | undefined;
export const getDir = () =>
  (_dir = _dir ?? new Directory(Paths.document, "songs"));
const getLib = () => (_lib = _lib ?? new File(Paths.document, "library.json"));
export const uriOf = (s: Song) => new File(getDir(), s.file).uri;
export const artUri = (s: Song) =>
  s.art ? new File(getDir(), s.art).uri : undefined;

// أيقونات التطبيق: 8 ألوان، والتطبيق بيختار الأقرب للون اللي اخترته
const ICONS: [string, string][] = [
  ["red", "#ff2d3d"],
  ["orange", "#ff8a1f"],
  ["yellow", "#ffd21f"],
  ["green", "#2fd16b"],
  ["teal", "#19c8c0"],
  ["blue", "#3d8bff"],
  ["purple", "#9b5cff"],
  ["pink", "#ff5cae"],
];
const nearestIcon = (hex: string) => {
  const c = hex2rgb(hex);
  let best = ICONS[0][0],
    d0 = Infinity;
  for (const [n, h] of ICONS) {
    const r = hex2rgb(h);
    const d = (c[0] - r[0]) ** 2 + (c[1] - r[1]) ** 2 + (c[2] - r[2]) ** 2;
    if (d < d0) {
      d0 = d;
      best = n;
    }
  }
  return best;
};
function saveArt(file: string, pic: { mime: string; data: Uint8Array }) {
  const name = `${file}.${pic.mime.includes("png") ? "png" : "jpg"}`;
  const f = new File(getDir(), name);
  if (!f.exists) f.create();
  f.write(pic.data);
  return name;
}
let AI: any = null;
try {
  AI = require("expo-alternate-app-icons");
} catch {}
export const parseName = (file: string) => {
  const n = file.replace(/\.[^/.]+$/, "");
  const i = n.indexOf(" - ");
  return i > 0
    ? { name: n.slice(i + 3).trim(), artist: n.slice(0, i).trim() }
    : { name: n, artist: "Unknown artist" };
};
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// بنحمّل الأغنية في مشغّل مؤقت عشان نعرف مدتها
async function probe(uri: string) {
  let p: any;
  try {
    p = createAudioPlayer({ uri });
    for (let i = 0; i < 30; i++) {
      if (p.duration > 0) return p.duration as number;
      await sleep(100);
    }
  } catch {
  } finally {
    try {
      p?.remove();
    } catch {}
  }
  return 0;
}

const Ctx = createContext<any>(null);
export const useApp = () => useContext(Ctx);

export function AppProvider({ children }: { children: ReactNode }) {
  const [songs, setSongs] = useState<Song[]>([]);
  const [favs, setFavs] = useState<string[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [accent, setAccent] = useState("#ff2d3d");
  const [speed, setSpeed] = useState(1);
  const [volume, setVolume] = useState(1);
  const [haptics, setHaptics] = useState(true);
  const [showDur, setShowDur] = useState(true);
  const [sortKey, setSortKey] = useState<SortKey>("title");
  const [bg, setBg] = useState<Bg | null>(null);
  const [keepBoth, setKeepBoth] = useState<string[]>([]);
  const [iconSync, setIconSync] = useState(true);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState<Repeat>("off");
  const [loaded, setLoaded] = useState(false);
  const [broken, setBroken] = useState<string[]>([]);
  const [currentId, setCurrentId] = useState<string | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [screenReader, setScreenReader] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);

  const queue = useRef<string[]>([]);
  const pending = useRef<{ timer: any; expire?: () => void } | null>(null);
  const player = useAudioPlayer(null);
  const status = useAudioPlayerStatus(player);
  const hasBg = !!bg;
  const theme = useMemo(() => makeTheme(accent, hasBg), [accent, hasBg]);
  hap.on = haptics;

  // ---- تحميل وحفظ المكتبة ----
  useEffect(() => {
    (async () => {
      try {
        if (!getDir().exists) getDir().create();
        if (getLib().exists) {
          const d = JSON.parse(await getLib().text());
          const list: Song[] = d.songs ?? [];
          setSongs(list);
          setBroken(
            list
              .filter((x) => !new File(getDir(), x.file).exists)
              .map((x) => x.id),
          );
          setFavs(d.favs ?? []);
          setPlaylists(d.playlists ?? []);
          if (d.accent) setAccent(d.accent);
          if (d.speed) setSpeed(d.speed);
          if (typeof d.volume === "number") setVolume(d.volume);
          if (typeof d.haptics === "boolean") setHaptics(d.haptics);
          if (typeof d.showDur === "boolean") setShowDur(d.showDur);
          if (d.sortKey) setSortKey(d.sortKey);
          if (d.bg) setBg(d.bg);
          if (d.keepBoth) setKeepBoth(d.keepBoth);
          if (typeof d.iconSync === "boolean") setIconSync(d.iconSync);
          const keep = new Set(
            list.flatMap((x) => [x.file, x.art].filter(Boolean) as string[]),
          );
          for (const f of getDir().list())
            if (f instanceof File && !keep.has(f.name)) {
              try {
                f.delete();
              } catch {}
            }
        }
      } catch {}
      setLoaded(true);
    })();
    AccessibilityInfo.isScreenReaderEnabled().then(setScreenReader);
    AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion);
    const a = AccessibilityInfo.addEventListener(
      "screenReaderChanged",
      setScreenReader,
    );
    const b = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      setReduceMotion,
    );
    setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: "doNotMix",
    }).catch(() => {});
    return () => {
      a.remove();
      b.remove();
    };
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      if (!getLib().exists) getLib().create();
      getLib().write(
        JSON.stringify({
          songs,
          favs,
          playlists,
          accent,
          speed,
          volume,
          haptics,
          showDur,
          sortKey,
          bg,
          keepBoth,
          iconSync,
        }),
      );
    } catch {}
  }, [
    loaded,
    songs,
    favs,
    playlists,
    accent,
    speed,
    volume,
    haptics,
    showDur,
    sortKey,
    bg,
    keepBoth,
    iconSync,
  ]);

  // ---- رسالة Undo: بتفضل 10 ثواني، وبعدها الحذف يتنفّذ فعلاً ----
  function flushToast() {
    const t = pending.current;
    if (!t) return;
    clearTimeout(t.timer);
    t.expire?.();
    pending.current = null;
    setToast(null);
  }
  function showToast(message: string, undo?: () => void, expire?: () => void) {
    flushToast();
    const id = Date.now();
    const timer = setTimeout(flushToast, 10000);
    pending.current = { timer, expire };
    setToast({
      id,
      message,
      undo: undo
        ? () => {
            clearTimeout(timer);
            pending.current = null;
            setToast(null);
            undo();
          }
        : undefined,
    });
  }

  // ---- استيراد الأغاني ----
  async function importSongs(assets: DocumentPicker.DocumentPickerAsset[]) {
    const added: Song[] = [];
    for (const a of assets) {
      try {
        const file = `${Date.now()}-${added.length}-${a.name.replace(/[^\w.\- ]+/g, "_")}`;
        const dest = new File(getDir(), file);
        await new File(a.uri).copy(dest);
        try {
          new File(a.uri).delete();
        } catch {}
        const song: Song = {
          id: file,
          file,
          ...parseName(a.name),
          artChecked: true,
        };
        try {
          const t = readTags(await dest.bytes());
          if (t.title) song.name = t.title;
          if (t.artist) song.artist = t.artist;
          if (t.pic) song.art = saveArt(file, t.pic);
        } catch {}
        added.push(song);
      } catch {}
    }
    if (!added.length) {
      Alert.alert("Could not add", "The files could not be copied. Try again.");
      return;
    }
    setSongs((p) => [...p, ...added]);
    showToast(`Added ${added.length} ${added.length === 1 ? "song" : "songs"}`);
    for (const s of added) {
      const d = await probe(uriOf(s));
      if (d)
        setSongs((p) => p.map((x) => (x.id === s.id ? { ...x, dur: d } : x)));
    }
  }
  async function pickMusic() {
    const r = await DocumentPicker.getDocumentAsync({
      type: "audio/*",
      multiple: true,
      copyToCacheDirectory: true,
    });
    if (!r.canceled) await importSongs(r.assets);
  }

  // ---- التشغيل ----
  const current = songs.find((x) => x.id === currentId) ?? null;

  function play(song: Song, list?: Song[]) {
    if (list) queue.current = list.map((x) => x.id);
    if (!new File(getDir(), song.file).exists) {
      setBroken((p) => (p.includes(song.id) ? p : [...p, song.id]));
      return;
    }
    try {
      player.replace({ uri: uriOf(song) });
      player.play();
    } catch {
      setBroken((p) => (p.includes(song.id) ? p : [...p, song.id]));
      return;
    }
    setCurrentId(song.id);
    try {
      player.setPlaybackRate(speed);
      player.volume = volume;
    } catch {}
  }

  function step(dir: 1 | -1, auto = false) {
    const ids = queue.current.length ? queue.current : songs.map((x) => x.id);
    const list = ids
      .map((id) => songs.find((x) => x.id === id))
      .filter(Boolean) as Song[];
    if (!list.length) return;
    if (dir === -1 && !auto && currentId && status.currentTime > 3) {
      player.seekTo(0);
      return;
    }
    const i = list.findIndex((x) => x.id === currentId);
    if (shuffle && dir === 1) {
      play(list[Math.floor(Math.random() * list.length)]);
      return;
    }
    if (auto && repeat === "off" && i === list.length - 1) {
      player.pause();
      player.seekTo(0);
      return;
    }
    play(list[i === -1 ? 0 : (i + dir + list.length) % list.length]);
  }

  function togglePlay(list: Song[]) {
    if (!current) {
      if (list.length) play(list[0], list);
      return;
    }
    if (status.playing) player.pause();
    else player.play();
  }

  useEffect(() => {
    if (!status.didJustFinish) return;
    if (repeat === "one") {
      player.seekTo(0);
      player.play();
    } else step(1, true);
  }, [status.didJustFinish]);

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
  const toggleFav = (id: string) =>
    setFavs((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  // ---- الأغاني والبلاي ليست (كل الحذف ليه Undo) ----
  function removeSong(s: Song) {
    const idx = songs.findIndex((x) => x.id === s.id);
    const wasFav = favs.includes(s.id);
    const inPl = playlists
      .filter((p) => p.songIds.includes(s.id))
      .map((p) => p.id);
    if (s.id === currentId) {
      player.pause();
      setCurrentId(null);
    }
    setSongs((p) => p.filter((x) => x.id !== s.id));
    setFavs((p) => p.filter((x) => x !== s.id));
    setBroken((p) => p.filter((x) => x !== s.id));
    setPlaylists((p) =>
      p.map((pl) => ({ ...pl, songIds: pl.songIds.filter((x) => x !== s.id) })),
    );
    showToast(
      `Removed “${s.name}” from your library`,
      () => {
        setSongs((p) => {
          const c = [...p];
          c.splice(Math.min(idx, c.length), 0, s);
          return c;
        });
        if (wasFav) setFavs((p) => [...p, s.id]);
        setPlaylists((p) =>
          p.map((pl) =>
            inPl.includes(pl.id)
              ? { ...pl, songIds: [...pl.songIds, s.id] }
              : pl,
          ),
        );
      },
      () => {
        try {
          new File(getDir(), s.file).delete();
        } catch {}
        if (s.art) {
          try {
            new File(getDir(), s.art).delete();
          } catch {}
        }
      },
    );
  }
  function createPlaylist(name: string, ids: string[] = []) {
    const id = String(Date.now());
    setPlaylists((p) => [...p, { id, name, songIds: ids }]);
    return id;
  }
  const renamePlaylist = (id: string, name: string) =>
    setPlaylists((p) => p.map((x) => (x.id === id ? { ...x, name } : x)));
  function addToPlaylist(id: string, ids: string[]) {
    setPlaylists((p) =>
      p.map((x) =>
        x.id === id
          ? {
              ...x,
              songIds: [
                ...x.songIds,
                ...ids.filter((i) => !x.songIds.includes(i)),
              ],
            }
          : x,
      ),
    );
    const name = playlists.find((x) => x.id === id)?.name ?? "playlist";
    showToast(
      `Added ${ids.length} ${ids.length === 1 ? "song" : "songs"} to ${name}`,
    );
  }
  function removeFromPlaylist(id: string, s: Song) {
    const pl = playlists.find((x) => x.id === id);
    if (!pl) return;
    const idx = pl.songIds.indexOf(s.id);
    setPlaylists((p) =>
      p.map((x) =>
        x.id === id
          ? { ...x, songIds: x.songIds.filter((i) => i !== s.id) }
          : x,
      ),
    );
    showToast(`Removed “${s.name}” from ${pl.name}`, () =>
      setPlaylists((p) =>
        p.map((x) => {
          if (x.id !== id) return x;
          const c = [...x.songIds];
          c.splice(Math.min(idx, c.length), 0, s.id);
          return { ...x, songIds: c };
        }),
      ),
    );
  }
  function deletePlaylist(id: string) {
    const idx = playlists.findIndex((x) => x.id === id);
    const pl = playlists[idx];
    if (!pl) return;
    setPlaylists((p) => p.filter((x) => x.id !== id));
    showToast(`Deleted playlist “${pl.name}”`, () =>
      setPlaylists((p) => {
        const c = [...p];
        c.splice(Math.min(idx, c.length), 0, pl);
        return c;
      }),
    );
  }
  const storageBytes = () => {
    let t = 0;
    for (const x of songs) {
      try {
        t += new File(getDir(), x.file).size ?? 0;
      } catch {}
    }
    return t;
  };

  // ---- أزرار شاشة القفل / مركز التحكم ----
  const mcReady = useRef<Promise<unknown> | null>(null);
  const mcH = useRef<any>({});
  mcH.current = {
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
      const h = mcH.current;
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
        duration: status.duration || undefined,
        elapsedTime: status.currentTime,
      }),
    );
  }, [currentId, status.duration]);
  useEffect(() => {
    if (!current) return;
    mcDo(() => playState(status.currentTime));
  }, [status.playing, currentId, speed]);
  // لو الأغنية المعروفة مدتها ناقصة، نكمّلها أول ما تتحمّل
  useEffect(() => {
    if (current && !current.dur && status.duration > 0)
      setSongs((p) =>
        p.map((x) =>
          x.id === current.id ? { ...x, dur: status.duration } : x,
        ),
      );
  }, [currentId, status.duration]);

  // ---- صور الأغاني للأغاني القديمة (واحدة واحدة) ----
  const artBusy = useRef(false);
  useEffect(() => {
    if (!loaded || artBusy.current) return;
    const todo = songs.find((x) => !x.artChecked && !broken.includes(x.id));
    if (!todo) return;
    artBusy.current = true;
    (async () => {
      let art: string | undefined;
      try {
        const t = readTags(await new File(getDir(), todo.file).bytes());
        if (t.pic) art = saveArt(todo.file, t.pic);
      } catch {}
      setSongs((p) =>
        p.map((x) =>
          x.id === todo.id
            ? { ...x, artChecked: true, ...(art ? { art } : {}) }
            : x,
        ),
      );
      artBusy.current = false;
    })();
  }, [loaded, songs, broken]);

  // ---- صورة الخلفية ----
  async function chooseBackground() {
    const r = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.85,
    });
    if (r.canceled || !r.assets?.[0]) return;
    try {
      const uri = r.assets[0].uri;
      const ext = (uri.split(".").pop() ?? "jpg").split("?")[0].slice(0, 5);
      const file = `bg-${Date.now()}.${ext}`;
      await new File(uri).copy(new File(Paths.document, file));
      if (bg) {
        try {
          new File(Paths.document, bg.file).delete();
        } catch {}
      }
      setBg({
        file,
        blur: bg?.blur ?? 40,
        bright: bg?.bright ?? 60,
        match: bg?.match ?? false,
      });
    } catch {
      Alert.alert("Could not set the image", "Try a different image.");
    }
  }
  function removeBackground() {
    if (bg) {
      try {
        new File(Paths.document, bg.file).delete();
      } catch {}
    }
    setBg(null);
  }
  const setBgOpts = (o: Partial<Bg>) => setBg((b) => (b ? { ...b, ...o } : b));

  // ---- أيقونة التطبيق بتتغير مع اللون (بعد ما تبطّل تحرّك اللون بثانيتين) ----
  useEffect(() => {
    if (!loaded || !iconSync || !AI) return;
    const t = setTimeout(async () => {
      try {
        if (!AI.supportsAlternateIcons) return;
        const want = nearestIcon(accent);
        const target =
          want === "red" ? null : want[0].toUpperCase() + want.slice(1);
        if ((AI.getAppIconName() ?? null) === target) return;
        await AI.setAlternateAppIcon(target);
      } catch {}
    }, 2000);
    return () => clearTimeout(t);
  }, [accent, iconSync, loaded]);

  const value = {
    bg,
    setBgOpts,
    chooseBackground,
    removeBackground,
    keepBoth,
    setKeepBoth,
    iconSync,
    setIconSync,
    songs,
    favs,
    playlists,
    broken,
    loaded,
    theme,
    accent,
    setAccent,
    speed,
    volume,
    haptics,
    setHaptics,
    showDur,
    setShowDur,
    sortKey,
    setSortKey,
    shuffle,
    setShuffle,
    repeat,
    setRepeat,
    currentId,
    current,
    status,
    player,
    toast,
    flushToast,
    screenReader,
    reduceMotion,
    pickMusic,
    play,
    step,
    togglePlay,
    chooseSpeed,
    chooseVolume,
    toggleFav,
    removeSong,
    createPlaylist,
    renamePlaylist,
    addToPlaylist,
    removeFromPlaylist,
    deletePlaylist,
    storageBytes,
    seekTo: (p: number) => {
      player.seekTo(p);
      mcDo(() => playState(p));
    },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
