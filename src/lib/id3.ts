// قراءة بيانات ملفات MP3 (ID3v2): العنوان، الفنان، وصورة الغلاف
const text = (b: Uint8Array, enc: number) => {
  if (!b.length) return '';
  if (enc === 0 || enc === 3) {
    let s = '';
    for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
    s = s.replace(/\0+$/, '');
    if (enc === 3) { try { return decodeURIComponent(escape(s)); } catch {} }
    return s;
  }
  let i = 0, le = true;
  if (b[0] === 0xff && b[1] === 0xfe) i = 2;
  else if (b[0] === 0xfe && b[1] === 0xff) { i = 2; le = false; }
  else if (enc === 2) le = false;
  let s = '';
  for (; i + 1 < b.length; i += 2) {
    const c = le ? b[i] | (b[i + 1] << 8) : (b[i] << 8) | b[i + 1];
    if (c === 0) break;
    s += String.fromCharCode(c);
  }
  return s;
};
const sync = (b: Uint8Array, o: number) => (b[o] << 21) | (b[o + 1] << 14) | (b[o + 2] << 7) | b[o + 3];
const be32 = (b: Uint8Array, o: number) => ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;

export function readTags(b: Uint8Array) {
  const out: { title?: string; artist?: string; pic?: { mime: string; data: Uint8Array } } = {};
  if (b.length < 10 || b[0] !== 0x49 || b[1] !== 0x44 || b[2] !== 0x33) return out;
  const ver = b[3];
  const end = Math.min(b.length, 10 + sync(b, 6));
  let p = 10;
  if (b[5] & 0x40) p += ver === 4 ? sync(b, p) : 4 + be32(b, p);
  while (p + 10 <= end) {
    const id = String.fromCharCode(b[p], b[p + 1], b[p + 2], b[p + 3]);
    if (!/^[A-Z0-9]{4}$/.test(id)) break;
    const size = ver === 4 ? sync(b, p + 4) : be32(b, p + 4);
    const body = p + 10;
    if (size <= 0 || body + size > b.length) break;
    const f = b.subarray(body, body + size);
    if (id === 'TIT2' || id === 'TPE1') {
      const v = text(f.subarray(1), f[0]).trim();
      if (v) { if (id === 'TIT2') out.title = v; else out.artist = v; }
    } else if (id === 'APIC' && !out.pic) {
      const enc = f[0];
      let i = 1, mime = '';
      while (i < f.length && f[i] !== 0) mime += String.fromCharCode(f[i++]);
      i += 2; // نهاية النوع + نوع الصورة
      if (enc === 1 || enc === 2) { while (i + 1 < f.length && !(f[i] === 0 && f[i + 1] === 0)) i += 2; i += 2; }
      else { while (i < f.length && f[i] !== 0) i++; i++; }
      if (i < f.length) out.pic = { mime: mime || 'image/jpeg', data: f.subarray(i) };
    }
    p = body + size;
  }
  return out;
}
