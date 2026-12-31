import fs from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import type { LngLat } from '@/lib/types';

/**
 * How far out at sea a place is. `data/sea.bin.gz` holds one number for every 0.01 degree
 * square from 66 E, 26 N: 0 on land and inland water, else tenths of a km to the nearest
 * land (at most 12 km), and 200 for open sea on every side. Made from the detailed
 * OpenStreetMap coastline (© OpenStreetMap contributors, ODbL).
 */
const W = 3200, H = 2100, STEP = 0.01, OPEN = 200;
let grid: Buffer | null = null;
const at = (i: number, j: number) => {
  grid ??= gunzipSync(fs.readFileSync(path.join(process.cwd(), 'data', 'sea.bin.gz')));
  return i < 0 || j < 0 || i >= W || j >= H ? 0 : grid[j * W + i];
};
const cell = (p: LngLat): [number, number] => [Math.floor((p[0] - 66) / STEP), Math.floor((26 - p[1]) / STEP)];

/** Km from the nearest land, or 0 when the place is not in the sea. */
export const offshore = (p: LngLat) => Math.min(12, at(...cell(p)) / 10);

/** From a place in the sea, a way out to open water that keeps off the shore. */
export function outToSea(p: LngLat): LngLat[] | null {
  const [ci, cj] = cell(p), key = (i: number, j: number) => j * W + i, k = Math.cos((p[1] * Math.PI) / 180);
  if (!at(ci, cj)) return null;
  const cost = new Map([[key(ci, cj), 0]]), from = new Map<number, number>(), edge = new Set([key(ci, cj)]), done = new Set<number>();
  while (edge.size && done.size < 6000) {
    let c = -1, least = Infinity;
    for (const e of edge) if (cost.get(e)! < least) { least = cost.get(e)!; c = e; }
    edge.delete(c); done.add(c);
    const i = c % W, j = (c - i) / W;
    if (at(i, j) === OPEN) {
      const cells: LngLat[] = [];
      for (let q: number | undefined = c; q !== undefined; q = from.get(q)) cells.unshift([66 + ((q % W) + 0.5) * STEP, 26 - (Math.floor(q / W) + 0.5) * STEP]);
      cells[0] = p;
      return cells.map((q, n) => { // a running mean takes the corners off
        const r = Math.min(3, n, cells.length - 1 - n), part = cells.slice(n - r, n + r + 1);
        return r ? [part.reduce((s, v) => s + v[0], 0) / part.length, part.reduce((s, v) => s + v[1], 0) / part.length] : q;
      });
    }
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) {
      const d = at(i + a, j + b), q = key(i + a, j + b);
      if (!d || done.has(q)) continue;
      const v = least + Math.hypot(a * k, b) * (1 + 4 * Math.exp(-d / 6));
      if (v < (cost.get(q) ?? Infinity)) { cost.set(q, v); from.set(q, c); edge.add(q); }
    }
  }
  return null;
}
