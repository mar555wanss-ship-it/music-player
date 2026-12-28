import type { Song } from '../store/app';

const norm = (t: string) => t.toLowerCase().replace(/\(\d+\)/g, '').replace(/\bcopy\b/g, '').replace(/[\s\-_.,()\[\]'"!?]+/g, '');
export const groupKey = (g: Song[]) => g.map((x) => x.id).sort().join('|');

// أغاني ليها نفس الاسم تقريباً (مع تجاهل "copy" و(1) وغيرهم)
export function findSimilar(songs: Song[], keep: string[]): Song[][] {
  const m: Record<string, Song[]> = {};
  songs.forEach((x) => {
    const k = norm(x.name);
    if (k) (m[k] = m[k] ?? []).push(x);
  });
  return Object.values(m).filter((g) => {
    if (g.length < 2 || keep.includes(groupKey(g))) return false;
    const artists = new Set(g.filter((x) => x.artist !== 'Unknown artist').map((x) => norm(x.artist)));
    return artists.size <= 1;
  });
}
