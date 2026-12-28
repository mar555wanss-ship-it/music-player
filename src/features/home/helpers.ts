import { Dimensions } from 'react-native';
import type { Song } from '../../store/app';

export type Tab = 'favs' | 'playlists' | 'tracks' | 'artists';
export type Group = { kind: 'playlist' | 'artist'; key: string } | null;
export type Sheet = { kind: 'add' | 'addto' | 'sort' | 'speed'; song?: Song } | null;
export type Pop = { kind: 'song' | 'menu' | 'playlist'; song?: Song; y: number } | null;
export type Prompt = { title: string; onSubmit: (v: string) => void; value: string } | null;
export type Picker = { plId: string; source: string; sel: string[] } | null;

export const H = Dimensions.get('window').height;
export const ROW_H = 62, H_HEAD = 52, H_TABS = 50, H_SEARCH = 52;
export const LET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ#'.split('');
export const TITLES = { favs: 'Favorites', playlists: 'Playlists', tracks: 'Home', artists: 'Artists' };
export const TABS: [Tab, string][] = [['favs', 'Favorites'], ['playlists', 'Playlists'], ['tracks', 'Tracks'], ['artists', 'Artists']];
export const SORTS: [string, string][] = [['title', 'Title A–Z'], ['artist', 'Artist A–Z'], ['recent', 'Recently added']];

export const fmt = (s: number) => {
  const t = Number.isFinite(s) && s > 0 ? Math.floor(s) : 0;
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};
export const letterOf = (x: Song, key: string) => {
  const c = ((key === 'artist' ? x.artist : x.name).trim()[0] ?? '#').toUpperCase();
  return /[A-Z]/.test(c) ? c : '#';
};
export const hash = (t: string) => [...t].reduce((a, c) => a + c.charCodeAt(0), 0);
export const sortSongs = (list: Song[], key: string) =>
  key === 'recent'
    ? [...list].reverse()
    : [...list].sort((a, b) => (key === 'artist' ? a.artist.localeCompare(b.artist) || a.name.localeCompare(b.name) : a.name.localeCompare(b.name)));
