import type { LngLat } from './types';

export function encode(points: LngLat[]): string {
  let out = '', px = 0, py = 0;
  const put = (v: number) => {
    v = v < 0 ? ~(v << 1) : v << 1;
    while (v >= 32) { out += String.fromCharCode((32 | (v & 31)) + 63); v >>= 5; }
    out += String.fromCharCode(v + 63);
  };
  for (const [lng, lat] of points) {
    const x = Math.round(lng * 1e5), y = Math.round(lat * 1e5);
    put(y - py); put(x - px); px = x; py = y;
  }
  return out;
}

export function decode(text: string): LngLat[] {
  const out: LngLat[] = [];
  let i = 0, x = 0, y = 0;
  const take = () => {
    let r = 0, s = 0, b: number;
    do { b = text.charCodeAt(i++) - 63; r |= (b & 31) << s; s += 5; } while (b >= 32);
    return r & 1 ? ~(r >> 1) : r >> 1;
  };
  while (i < text.length) { y += take(); x += take(); out.push([x / 1e5, y / 1e5]); }
  return out;
}
