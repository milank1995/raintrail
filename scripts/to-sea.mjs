// The last few kilometres of every river that reaches the sea. The way out of the mouth
// stops at the first open water, which on the map can still look like part of the river.
// This carries each line straight on over water, until there is sea on every side of it.

/** Rivers that the river data calls "ending in the Rann", but which run into a tidal creek
 *  of the sea. The way through the creek is read from the satellite picture. */
const CREEKS = {
  Aji: [[70.4542, 22.95993], [70.438, 22.963], [70.418, 22.949], [70.392, 22.935], [70.356, 22.922], [70.315, 22.903], [70.265, 22.886]],
  'near Lakhpat': [[68.51821, 23.48959], [68.503, 23.468], [68.497, 23.439], [68.488, 23.41], [68.468, 23.386], [68.436, 23.375]],
  Ranlaro: [[68.72529, 23.2966], [68.668, 23.2966], [68.636, 23.3], [68.616, 23.277], [68.611, 23.257], [68.582, 23.242], [68.545, 23.232]],
};

const RAD = Math.PI / 180;
const km = (a, b) => Math.hypot((b[0] - a[0]) * Math.cos(a[1] * RAD), b[1] - a[1]) * 111.2;
const round = p => p.map(v => +v.toFixed(5));
const along = (a, b, step) => { const n = Math.max(1, Math.ceil(km(a, b) / step)); return Array.from({ length: n }, (_, i) => [a[0] + (b[0] - a[0]) * (i + 1) / n, a[1] + (b[1] - a[1]) * (i + 1) / n]); };

/**
 * @param {any} out bridges.json, changed in place
 * @param {{ P: [number, number][], ends: Map<number, any>, mask: Uint8Array }} net `ends`: the last point of each river and where it goes
 */
export function toSea(out, { P, ends, mask }) {
  const wet = (i, j) => i >= 0 && j >= 0 && i < 1066 && j < 1100 && mask[j * 1066 + i] === 0;
  const cell = p => [Math.floor((p[0] - 66) / 0.03), Math.floor((38 - p[1]) / 0.03)];
  const clear = (i, j, r) => { for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) if (!wet(i + a, j + b)) return false; return true; };
  const count = { further: 0, already: 0, creeks: 0, stuck: [] };

  const further = path => {
    const p = path.at(-1), [ci, cj] = cell(p);
    // the direction the river leaves in, over its last 3 km
    const back = path.findLast(q => km(q, p) > 3) ?? path[0], ahead = Math.atan2(p[1] - back[1], p[0] - back[0]);
    for (const r of [2, 1]) { // about 7 km from land; or 4 km, in narrow bays
      if (clear(ci, cj, r)) { count.already++; return []; }
      let best = null, least = 1e9;
      for (let a = -7; a <= 7; a++) for (let b = -7; b <= 7; b++) {
        if (!clear(ci + a, cj + b, r)) continue;
        const q = [66 + (ci + a + 0.5) * 0.03, 38 - (cj + b + 0.5) * 0.03], d = km(p, q);
        const turn = Math.abs(Math.atan2(Math.sin(Math.atan2(q[1] - p[1], q[0] - p[0]) - ahead), Math.cos(Math.atan2(q[1] - p[1], q[0] - p[0]) - ahead)));
        const cost = d * (1 + turn * 0.35);
        if (cost < least && along(p, q, 0.4).every(s => wet(...cell(s)))) { least = cost; best = q; }
      }
      if (best) { count.further++; return along(p, best, 0.5).map(round); }
    }
    // behind a sandbar or an island: go round, from one patch of water to the next
    const from = new Map([[`${ci},${cj}`, null]]), queue = [[ci, cj]];
    for (const [i, j] of queue) {
      if (clear(i, j, 1)) {
        const way = [];
        for (let k = `${i},${j}`; k && from.get(k); k = from.get(k)) { const [a, b] = k.split(',').map(Number); way.unshift([66 + (a + 0.5) * 0.03, 38 - (b + 0.5) * 0.03]); }
        count.further++;
        return way.flatMap((q, k) => along(k ? way[k - 1] : p, q, 0.5)).map(round);
      }
      if (queue.length > 4000) break;
      for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) { const key = `${i + a},${j + b}`; if (wet(i + a, j + b) && !from.has(key)) { from.set(key, `${i},${j}`); queue.push([i + a, j + b]); } }
    }
    count.stuck.push(p);
    return [];
  };

  for (const [name, line] of Object.entries(CREEKS)) {
    let end = -1;
    for (const [i, t] of ends) if (t === 'R' && km(P[i], line[0]) < 0.3) end = i;
    if (end < 0) { console.log(`${name}: its end was not found`); continue; }
    let p = line;
    for (let k = 0; k < 2; k++) p = [p[0], ...p.slice(1).flatMap((b, i) => { const a = p[i]; return [[a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]]; }), p.at(-1)];
    out.border[end] = { path: [P[end], ...p.slice(1).map(round)], to: null };
    count.creeks++;
  }
  for (const [i, t] of ends) {
    const b = out.border[i];
    if (b ? b.to : t !== 'A' && t !== 'B') continue;
    const path = b?.path ?? [P[i]], lead = path.length > 1 ? path : [P[Math.max(0, i - 12)], P[i]];
    const more = further(lead);
    if (more.length) out.border[i] = { path: [...path, ...more], to: null };
  }
  for (const r of Object.values(out.abroad)) if (!out.abroad[r.to] && !r.to.includes('Rann')) r.p = [...r.p, ...further(r.p)];
  console.log(`to the open sea: ${count.further} carried further, ${count.already} already there, ${count.creeks} of ${Object.keys(CREEKS).length} creeks, ${count.stuck.length} with no wider water`);
  return count;
}
