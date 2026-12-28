export const hex2rgb = (h: string): number[] => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
export const rgb2hex = (r: number, g: number, b: number) =>
  '#' + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
export const mix = (a: string, b: string, t: number) => {
  const x = hex2rgb(a), y = hex2rgb(b);
  return rgb2hex(x[0] + (y[0] - x[0]) * t, x[1] + (y[1] - x[1]) * t, x[2] + (y[2] - x[2]) * t);
};
const lin = (v: number) => {
  v /= 255;
  return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
};
export const lum = (h: string) => {
  const [r, g, b] = hex2rgb(h);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
};
export const contrast = (a: string, b: string) => {
  const x = lum(a), y = lum(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};
export function hsv2hex(h: number, s: number, v: number) {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return rgb2hex(f(5) * 255, f(3) * 255, f(1) * 255);
}
export function hex2hsv(hex: string) {
  const [r, g, b] = hex2rgb(hex).map((v) => v / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s: max ? d / max : 0, v: max };
}

// ألوان التطبيق بتتحسب من اللون المختار، وبتتعدّل أوتوماتيك عشان الكلام يفضل مقروء
export function makeTheme(accent: string, hasBg = false) {
  const ref = '#0e0e10';
  let text = accent; // اللون كخط أو أيقونة على الخلفية السودا
  for (let i = 0; i < 12 && contrast(text, ref) < 4.5; i++) text = mix(text, '#ffffff', 0.12);
  const darkOn = contrast(accent, '#ffffff') < 3; // لون فاتح: الكلام فوقه يبقى أسود
  let fill = accent; // لون الأزرار والتابات
  if (!darkOn) for (let i = 0; i < 14 && contrast(fill, '#ffffff') < 4.5; i++) fill = mix(fill, '#000000', 0.07);
  for (let i = 0; i < 14 && contrast(fill, ref) < 1.8; i++) fill = mix(fill, '#ffffff', 0.08); // أسود/غامق جداً يتفتّح شوية عشان يبان
  const on = darkOn ? '#141414' : '#ffffff';
  let deep = mix(accent, '#000000', 0.45);
  for (let i = 0; i < 10 && contrast(deep, '#ffffff') < 4.5; i++) deep = mix(deep, '#000000', 0.1);
  for (let i = 0; i < 10 && contrast(deep, ref) < 1.7; i++) deep = mix(deep, '#ffffff', 0.06);
  const tints = [deep, mix(deep, '#000000', 0.25), mix(deep, '#000000', 0.12)];
  // لو فيه صورة خلفية، الكروت والشاشات بتبقى نص شفافة عشان الصورة تبان
  const base = '#000';
  const panel = '#0e0e10';
  const screen = '#000';
  return { accent, text, fill, on, deep, tints, base, panel, screen };
}
export type Theme = ReturnType<typeof makeTheme>;
