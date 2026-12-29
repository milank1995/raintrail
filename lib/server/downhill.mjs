// Finds the way water really runs from a place to the nearest river it can
// drain into, using terrain heights instead of a straight line.
//
// The rivers (and the sea) are filled outward, always growing from the lowest
// open cell. When the flood reaches the start, the cells it came through are
// the valley the water leaves by. This is a "priority flood": it never crosses
// a ridge while a lower way round exists.
import { PNG } from 'pngjs';

/** @typedef {[number, number]} LngLat */
/** @typedef {{ id: number, a: LngLat, b: LngLat }} Seed */

const SOURCE = process.env.TERRAIN_URL ?? 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium';
const RAD = Math.PI / 180;
const memory = new Map(); // recent tiles, as heights in metres

/** @returns {Promise<Float32Array>} */
async function download(key) {
  const r = await fetch(`${SOURCE}/${key}.png`, { signal: AbortSignal.timeout(8000) });
  if (!r.ok) throw new Error(`terrain ${key}: ${r.status}`);
  const { data } = PNG.sync.read(Buffer.from(await r.arrayBuffer()));
  const h = new Float32Array(65536);
  for (let i = 0; i < 65536; i++) h[i] = data[i * 4] * 256 + data[i * 4 + 1] + data[i * 4 + 2] / 256 - 32768;
  return h;
}

/** @returns {Promise<Float32Array>} */
function tile(z, x, y) {
  const key = `${z}/${x}/${y}`;
  let t = memory.get(key);
  if (!t) {
    // downloads sometimes time out just after the server starts, so each gets a second try
    t = download(key).catch(async () => { await new Promise(ok => setTimeout(ok, 300)); return download(key); });
    t.catch(() => memory.delete(key));
    memory.set(key, t);
    if (memory.size > 160) memory.delete(memory.keys().next().value);
  }
  return t;
}

/** A small binary heap of (height, cell). */
class Heap {
  k = []; v = [];
  get size() { return this.k.length; }
  push(k, v) {
    let i = this.k.length; this.k.push(k); this.v.push(v);
    while (i) { const p = (i - 1) >> 1; if (this.k[p] <= k) break; this.k[i] = this.k[p]; this.v[i] = this.v[p]; i = p; }
    this.k[i] = k; this.v[i] = v;
  }
  pop() {
    const top = [this.k[0], this.v[0]], k = this.k.pop(), v = this.v.pop(), n = this.k.length;
    if (n) {
      let i = 0;
      for (;;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && this.k[c + 1] < this.k[c]) c++; if (this.k[c] >= k) break; this.k[i] = this.k[c]; this.v[i] = this.v[c]; i = c; }
      this.k[i] = k; this.v[i] = v;
    }
    return top;
  }
}

/**
 * @param {LngLat} start
 * @param {Iterable<Seed>} seeds river pieces the water may join
 * @param {number} reach how far to look, in km
 * @param {((p: LngLat) => boolean) | null} [sea] tells open water; reaching it ends the way with id -1
 * @returns {Promise<{ path: LngLat[], id: number } | null>} path runs from start to the join
 */
export async function downhill(start, seeds, reach, sea = null) {
  const z = reach < 14 ? 11 : reach < 62 ? 10 : reach < 130 ? 9 : 8, size = 256 * 2 ** z;
  const px = lng => ((lng + 180) / 360) * size;
  const py = lat => ((1 - Math.log(Math.tan(lat * RAD) + 1 / Math.cos(lat * RAD)) / Math.PI) / 2) * size;
  const dLat = reach / 111.2, dLng = dLat / Math.cos(start[1] * RAD);
  const x0 = Math.floor(px(start[0] - dLng) / 256), x1 = Math.floor(px(start[0] + dLng) / 256);
  const y0 = Math.floor(py(start[1] + dLat) / 256), y1 = Math.floor(py(start[1] - dLat) / 256);
  const nx = x1 - x0 + 1, ny = y1 - y0 + 1, W = nx * 256, H = ny * 256;
  const height = new Float32Array(W * H);
  await Promise.all(Array.from({ length: nx * ny }, async (_, i) => {
    const tx = i % nx, ty = (i - tx) / nx, t = await tile(z, x0 + tx, y0 + ty);
    for (let r = 0; r < 256; r++) height.set(t.subarray(r * 256, r * 256 + 256), (ty * 256 + r) * W + tx * 256);
  }));

  const point = c => {
    const x = (c % W) + x0 * 256 + 0.5, y = Math.floor(c / W) + y0 * 256 + 0.5;
    return /** @type {LngLat} */ ([(x / size) * 360 - 180, Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / size))) / RAD]);
  };
  const from = new Int32Array(W * H).fill(-2), river = new Map(), open = new Heap();
  const plant = (c, id) => { if (from[c] === -2) { from[c] = -1; river.set(c, id); open.push(height[c], c); } };
  for (const s of seeds) {
    const ax = px(s.a[0]) - x0 * 256, ay = py(s.a[1]) - y0 * 256, bx = px(s.b[0]) - x0 * 256, by = py(s.b[1]) - y0 * 256;
    if (Math.max(ax, bx) < 0 || Math.max(ay, by) < 0 || Math.min(ax, bx) >= W || Math.min(ay, by) >= H) continue;
    const n = Math.ceil(Math.max(Math.abs(ax - bx), Math.abs(ay - by))) || 1;
    for (let i = 0; i <= n; i++) {
      const x = Math.floor(ax + ((bx - ax) * i) / n), y = Math.floor(ay + ((by - ay) * i) / n);
      if (x >= 0 && y >= 0 && x < W && y < H) plant(y * W + x, s.id);
    }
  }
  if (sea) for (let y = 0; y < H; y += 4) for (let x = 0; x < W; x += 4) if (sea(point(y * W + x))) plant(y * W + x, -1);

  const goal = Math.floor(py(start[1]) - y0 * 256) * W + Math.floor(px(start[0]) - x0 * 256);
  const around = [1, -1, W, -W, W + 1, W - 1, 1 - W, -1 - W];
  while (open.size && from[goal] === -2) {
    const [k, c] = open.pop(), cx = c % W;
    for (const o of around) {
      const d = c + o;
      if (d < 0 || d >= from.length || Math.abs((d % W) - cx) > 1 || from[d] !== -2) continue;
      from[d] = c; open.push(Math.max(k + 0.004, height[d]), d); // the tiny rise keeps the way short on dead flat ground
    }
  }
  if (from[goal] === -2) return null;
  const cells = [];
  let c = goal;
  for (;;) { cells.push(c); if (from[c] < 0) break; c = from[c]; }
  // cells make a staircase; a short running mean turns it back into a stream
  const raw = cells.map(point), path = raw.map((_, i) => {
    const r = Math.min(3, i, raw.length - 1 - i);
    let x = 0, y = 0;
    for (let j = i - r; j <= i + r; j++) { x += raw[j][0]; y += raw[j][1]; }
    return /** @type {LngLat} */ ([x / (2 * r + 1), y / (2 * r + 1)]);
  });
  path[0] = start;
  return { path: path.filter((_, i) => i % 2 === 0 || i === path.length - 1), id: river.get(c) ?? -1 };
}

/** Lowest point, and lowest and highest ground, within some km of a place. */
export async function heights(p, km) {
  const z = 11, size = 256 * 2 ** z, X = ((p[0] + 180) / 360) * size;
  const Y = ((1 - Math.log(Math.tan(p[1] * RAD) + 1 / Math.cos(p[1] * RAD)) / Math.PI) / 2) * size;
  const metres = (40075017 * Math.cos(p[1] * RAD)) / size, r = Math.round((km * 1000) / metres);
  let bottom = Infinity, high = -Infinity, bx = X, by = Y;
  for (let y = -r; y <= r; y += 2) for (let x = -r; x <= r; x += 2) {
    if (x * x + y * y > r * r) continue;
    const u = Math.floor(X + x), v = Math.floor(Y + y), t = await tile(z, u >> 8, v >> 8), h = t[(v & 255) * 256 + (u & 255)];
    const cost = h + Math.hypot(x, y) * 0.05; // of two equal floors, take the nearer
    if (cost < bottom) { bottom = cost; bx = u + 0.5; by = v + 0.5; }
    if (h > high) high = h;
  }
  return { low: /** @type {LngLat} */ ([(bx / size) * 360 - 180, Math.atan(Math.sinh(Math.PI * (1 - (2 * by) / size))) / RAD]), bottom, high };
}

/** @param {LngLat[]} p */
export function lengthOf(p) {
  let d = 0;
  for (let i = 1; i < p.length; i++) d += Math.hypot((p[i][0] - p[i - 1][0]) * Math.cos(((p[i][1] + p[i - 1][1]) / 2) * RAD), p[i][1] - p[i - 1][1]) * 111.2;
  return d;
}
