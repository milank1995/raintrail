// Replaces the straight joins in the river data with real valleys.
// Run once: npm run gaps      Writes data/bridges.json, which the app then uses.
import { toSea } from './to-sea.mjs';
import fs from 'node:fs';
import { downhill, heights, lengthOf } from '../lib/server/downhill.mjs';

const read = f => fs.readFileSync(new URL(`../data/${f}`, import.meta.url));
const meta = JSON.parse(read('rivers.json')), abroad = JSON.parse(read('abroad.json')), gaps = JSON.parse(read('gaps.json')), bin = read('rivers.bin'), mask = read('mask.bin');
const n = meta.v, P = new Array(n), next = new Int32Array(n);
let k = 0, x = 0, y = 0;
const take = () => { let r = 0, m = 1, c; do { c = bin[k++]; r += (c & 127) * m; m *= 128; } while (c > 127); return r & 1 ? -(r + 1) / 2 : r / 2; };
for (let i = 0; i < n; i++) { x += take(); y += take(); P[i] = [x / 1e5, y / 1e5]; next[i] = i - 1; }
for (let c = 0, o = 0; c < meta.chains.length; c += 2) { next[o] = meta.chains[c + 1]; o += meta.chains[c]; }
// Which way each river runs, worked out from real heights (data/flow.json). The river data
// does not say, and the first guess sent some rivers over a mountain pass.
const flow = JSON.parse(read('flow.json')), was = next.slice();
for (const [a, b] of flow.back) for (let i = a; i <= b; i++) next[i] = i + 1;
for (const [i, j] of flow.turn) next[i] = j;
for (const [i] of [...flow.sea, ...flow.join]) next[i] = -1e9; // an outlet the data did not know about
const sea = p => { const i = Math.floor((p[0] - 66) / 0.03), j = Math.floor((38 - p[1]) / 0.03); return i >= 0 && j >= 0 && i < 1066 && j < 1100 && mask[j * 1066 + i] === 0; };
const round = p => p.map(q => q.map(v => Math.round(v * 1e5) / 1e5));

const run = async (jobs, label) => {
  let done = 0, failed = 0, at = 0;
  const worker = async () => { while (at < jobs.length) { const j = jobs[at++]; try { if (!(await j())) failed++; } catch (e) { failed++; if (failed < 4) console.log(String(e)); } if (++done % 25 === 0) console.log(`${label}: ${done} / ${jobs.length}`); } };
  await Promise.all([worker(), worker(), worker()]);
  console.log(`${label}: ${jobs.length - failed} fixed, ${failed} kept as they were`);
};
const out = { inside: {}, border: {}, abroad: {}, back: flow.back, turn: flow.turn, ends: Object.fromEntries(flow.sea) };

// The Manipur River was drawn through the wrong valley. These points lie in the right one,
// read from terrain heights; step 1 finds the way between them.
const closest = (p, q) => { let b = 1e9, k = 0; p.forEach((v, i) => { const d = lengthOf([v, q]); if (d < b) { b = d; k = i; } }); return k; };
const before = { manipur: abroad.manipur.p };
abroad.manipur.p = [[93.866, 24.226], [93.748, 23.935], [93.714, 23.728], [93.634, 23.634], [93.677, 23.489], [93.609, 23.375], [93.639, 23.145], [93.661, 22.975], [93.741, 22.905], [93.889, 22.807], [93.995, 22.812], [94.045, 22.87], [94.06, 23.01], [94.1, 23.2], [94.185, 23.2], [94.31, 23.195]];

// 1. Rivers outside India: long straight steps, and the last stretch to the river they join.
const parts = {}, joins = {};
const outside = [];
for (const [key, r] of Object.entries(abroad)) {
  parts[key] = r.p.map(p => [p]);
  for (let i = 1; i < r.p.length; i++) {
    const gap = lengthOf([r.p[i - 1], r.p[i]]);
    if (gap > 4) outside.push(async () => { const w = await downhill(r.p[i - 1], [{ id: 1, a: r.p[i], b: r.p[i] }], Math.max(8, gap * 1.6)); if (w && lengthOf(w.path) < gap * 3 + 4) { parts[key][i - 1] = round(w.path.slice(0, -1)); return true; } });
  }
  const parent = abroad[r.to], last = r.p.at(-1);
  if (parent) {
    const gap = Math.min(...parent.p.map(q => lengthOf([last, q])));
    if (gap > 2) outside.push(async () => { const w = await downhill(last, parent.p.slice(1).map((q, i) => ({ id: i, a: parent.p[i], b: q })), Math.max(12, gap * 1.8)); if (w && lengthOf(w.path) < gap * 4 + 6) { joins[key] = round(w.path); return true; } });
  }
}
await run(outside, 'outside India');
const index = {};
for (const [key, r] of Object.entries(abroad)) {
  index[key] = []; const p = [];
  parts[key].forEach((q, i) => { index[key][i] = p.length; p.push(...q); });
  if (joins[key]) p.push(...joins[key].slice(1));
  abroad[key] = out.abroad[key] = { ...r, p };
}
for (const [key, p] of Object.entries(before)) index[key] = p.map(q => index[key][closest(abroad[key].p.filter((_, i) => index[key].includes(i)), q)]);
// 2. The lines outside India are drawn from a small-scale map and climb hillsides.
//    In hilly country, lay them again along the valley floor.
const floor = async (p, km) => { const h = await heights(p, km); return { p: h.low, relief: h.high - h.bottom }; };
const relaid = [];
for (const key of Object.keys(abroad)) {
  const p = abroad[key].p, marks = [0];
  for (let i = 1, d = 0; i < p.length; i++) { d += lengthOf([p[i - 1], p[i]]); if (d >= 12 || i === p.length - 1) { marks.push(i); d = 0; } }
  const pieces2 = marks.slice(1).map((b, i) => p.slice(marks[i], b + 1));
  const ends = marks.map(() => null);
  relaid.push({ key, p, marks, pieces2, ends });
}
await run(relaid.flatMap(r => r.marks.map((m, i) => async () => {
  // both ends of a river stay where they are, because other rivers are joined to them
  const f = await floor(r.p[m], 2.5);
  r.ends[i] = { p: i === 0 || i === r.marks.length - 1 || f.relief < 150 ? r.p[m] : f.p, hilly: f.relief >= 150 };
  return true;
})), 'valley floors');
await run(relaid.flatMap(r => r.pieces2.map((old, i) => async () => {
  const a = r.ends[i], b = r.ends[i + 1];
  if (!a || !b || (!a.hilly && !b.hilly)) return false;
  const len = lengthOf(old), w = await downhill(a.p, [{ id: 1, a: b.p, b: b.p }], Math.max(9, len * 1.3));
  if (!w || lengthOf(w.path) > len * 2.2 + 5) return false;
  r.pieces2[i] = [...round(w.path).slice(0, -1), b.p];
  return true;
})), 'relaid in valleys');
for (const r of relaid) {
  // remember where each old point ended up, for the rivers that hand over to it
  const p = [], at = new Array(r.p.length);
  r.pieces2.forEach((q, i) => {
    const from = r.marks[i], to = r.marks[i + 1];
    for (let j = from; j <= to; j++) at[j] = p.length + Math.round(((j - from) / (to - from || 1)) * (q.length - 1));
    p.push(...(i === r.pieces2.length - 1 ? q : q.slice(0, -1)));
  });
  index[r.key] = index[r.key].map(j => Math.min(p.length - 1, at[j] ?? 0));
  abroad[r.key] = out.abroad[r.key] = { ...abroad[r.key], p };
}

// 3. The last stretches of the Ganga, Brahmaputra, Meghna, Indus and Irrawaddy, drawn
//    from the satellite picture. The small-scale map follows side channels there, or stops
//    before the sea. From its first point on, each line replaces what was there.
const traced = JSON.parse(read('traced.json'));
const rounded = p => { // cut the corners twice, keep both ends
  for (let k = 0; k < 2; k++) p = [p[0], ...p.slice(1).flatMap((b, i) => { const a = p[i]; return [[a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25], [a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]]; }), p.at(-1)];
  return p.flatMap((b, i) => { if (!i) return [b]; const a = p[i - 1], n = Math.ceil(lengthOf([a, b]) / 0.5); return Array.from({ length: n }, (_, j) => [a[0] + (b[0] - a[0]) * (j + 1) / n, a[1] + (b[1] - a[1]) * (j + 1) / n]); });
};
for (const [key, line] of Object.entries(traced)) {
  const old = abroad[key].p, cut = closest(old, line[0]), p = [...old.slice(0, cut), ...round(rounded(line))];
  index[key] = index[key].map(j => j < cut ? j : closest(p, old[j]));
  abroad[key] = out.abroad[key] = { ...abroad[key], p };
  console.log(`${key}: last ${Math.round(lengthOf(p.slice(cut)))} km follow the satellite picture`);
}

// every piece of those rivers, numbered so that a join can be found again
const pieces = [], where = [];
for (const [key, r] of Object.entries(abroad)) for (let i = 1; i < r.p.length; i++) { pieces.push({ id: where.length, a: r.p[i - 1], b: r.p[i] }); where.push([key, i]); }

const jobs = [];
for (const g of gaps) {
  const j = was[g], i = next[g] === j ? g : next[j] === g ? j : -1; // the join may now run the other way
  if (i < 0) continue;
  jobs.push(async () => {
    const a = P[i], b = P[next[i]], gap = lengthOf([a, b]), r = await downhill(a, [{ id: 1, a: b, b }], Math.max(5, gap * 1.8));
    if (r && lengthOf(r.path) < gap * 5 + 8) { out.inside[i] = round(r.path); return true; }
  });
}
for (let i = 0; i < n; i++) {
  const t = next[i] < 0 && next[i] > -1e9 && meta.term[-1 - next[i]];
  if (!Array.isArray(t)) continue;
  const a = P[i], spot = index[t[1]][t[2]], gap = lengthOf([a, abroad[t[1]].p[spot]]);
  out.border[i] = { path: [a], to: [t[1], spot] };
  if (gap < 1.5) continue;
  jobs.push(async () => {
    const r = await downhill(a, pieces, Math.min(240, Math.max(12, gap * 1.4)), sea);
    if (r) { out.border[i] = { path: round(r.path), to: r.id < 0 ? null : where[r.id] }; return true; }
  });
}
await run(jobs, 'joins');

// 4. The new outlets: valleys that were closed in by mountains because their last stretch,
//    often across the border, is missing. Terrain shows where the water goes from there.
out.links = {};
const rootOf = i => { while (next[i] >= 0) i = next[i]; return i; };
// Some steps are long and straight only until a valley replaces them: join at their ends, not halfway.
const jump = i => out.links[i] || out.inside[i] || lengthOf([P[i], P[next[i]]]) > 3;
const onward = i => jump(i) ? i : next[i];
const waiting = new Set(flow.join.map(j => j[0]));
let opened = 0;
for (const [end, reach, coast] of flow.join) {
  const [lng, lat] = P[end], dy = reach / 100, dx = dy / Math.cos(lat * Math.PI / 180), near = [];
  for (let i = 0; i < n; i++) {
    if (next[i] < 0 || Math.abs(P[i][1] - lat) > dy || Math.abs(P[i][0] - lng) > dx) continue;
    if (!waiting.has(rootOf(i))) near.push({ id: i, a: P[i], b: jump(i) ? P[i] : P[next[i]] }); // never into a valley that is still closed
  }
  where.forEach(([key, i], id) => { const q = abroad[key].p[i]; if (Math.abs(q[1] - lat) < dy && Math.abs(q[0] - lng) < dx) near.push({ id: n + id, a: abroad[key].p[i - 1], b: q }); });
  let done = false;
  for (const far of [reach, Math.min(120, reach * 2)]) {
    if (done) break;
    try {
      const r = await downhill(P[end], near, far, coast ? sea : null);
      if (!r) continue;
      if (r.id < 0) { out.border[end] = { path: round(r.path), to: null }; out.ends[end] = lng < 77.55 ? 'A' : 'B'; }
      else if (r.id >= n) { const to = where[r.id - n]; out.border[end] = { path: round(r.path), to }; out.ends[end] = ['T', ...to]; }
      else { const to = onward(r.id); out.links[end] = { to, path: [...round(r.path), P[to]] }; next[end] = to; }
      done = true; opened++; waiting.delete(end);
    } catch (e) { if (far !== reach) console.log(`outlet at ${lat}, ${lng}: ${e}`); }
  }
  if (!done) { out.ends[end] = 'D'; waiting.delete(end); console.log(`outlet at ${lat}, ${lng}: no way found`); }
}
console.log(`outlets: ${opened} of ${flow.join.length} opened`);

// 5. Rivers that stop on dry land in the data although they really reach another river.
//    Most of them belong to the Luni basin. Rivers that truly die in the desert
//    (Ghaggar, Kantli, the streams around Jaisalmer) are left alone on purpose.
const LOST = [ // river, lat and lng of its last point, how far to look in km
  ['Jojri', 26.067, 72.662, 45], ['Mithri', 25.444, 73.045, 20], ['Raipur Luni', 26.172, 73.746, 15], ['Mithari', 26.198, 73.272, 20],
  ['Sukhri', 26.177, 73.888, 15], ['Ver', 25.677, 72.184, 30], ['Luni Nala', 25.476, 72.331, 25], ['Amla Bala', 25.371, 72.997, 20],
  ['Chitrani Ka Bala', 25.324, 72.585, 18], ['Mameji Ka Wala', 25.589, 72.471, 20], ['Sukri', 26.5, 73.341, 18], ['Golaani', 26.304, 72.903, 18],
  ['Dhauli', 26.621, 73.576, 15], ['Banka Bala', 26.639, 73.781, 18], ['Umai', 22.807, 71.531, 8],
];
let linked = 0;
for (const [river, lat, lng, reach] of LOST) {
  let end = -1;
  for (let i = 0; i < n; i++) if (next[i] < 0 && next[i] > -1e9 && meta.term[-1 - next[i]] === 'D' && Math.hypot(P[i][0] - lng, P[i][1] - lat) < 0.002) end = i;
  if (end < 0) { console.log(`${river}: not found in the data`); continue; }
  const dy = reach / 100, dx = dy / Math.cos(lat * Math.PI / 180), near = [];
  for (let i = 0; i < n; i++) {
    if (next[i] < 0 || Math.abs(P[i][1] - lat) > dy || Math.abs(P[i][0] - lng) > dx) continue;
    const e = next[rootOf(i)];
    if ((e > -1e9 ? meta.term[-1 - e] : out.ends[rootOf(i)]) !== 'D') near.push({ id: i, a: P[i], b: jump(i) ? P[i] : P[next[i]] }); // only rivers that go somewhere, so never in a circle
  }
  try {
    const r = await downhill(P[end], near, reach);
    if (!r) { console.log(`${river}: no way found, kept as it was`); continue; }
    const to = onward(r.id);
    out.links[end] = { to, path: [...round(r.path), P[to]] };
    next[end] = to; linked++;
    console.log(`${river}: ${lengthOf(r.path).toFixed(1)} km on to the next river`);
  } catch (e) { console.log(`${river}: ${e}`); }
}
console.log(`lost rivers: ${linked} of ${LOST.length} joined`);
// 6. The river lines stop where the mouth begins to widen, often some way short of the sea.
//    Carry each one on, along the lowest ground and water, until it is well out at sea.
const cell = p => [Math.floor((p[0] - 66) / 0.03), Math.floor((38 - p[1]) / 0.03)];
const wet = (i, j) => i >= 0 && j >= 0 && i < 1066 && j < 1100 && mask[j * 1066 + i] === 0;
const around = (i, j) => { let c = 0; for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) if (wet(i + a, j + b)) c++; return c; };
const open = p => { const [i, j] = cell(p); return wet(i, j) && around(i, j) >= 7; }; // not a creek or a harbour
const mouths = [];
const outward = async from => {
  if (open(from)) return null;
  const [ci, cj] = cell(from);
  let far = 99;
  for (let a = -20; a <= 20; a++) for (let b = -20; b <= 20; b++) if (wet(ci + a, cj + b) && around(ci + a, cj + b) >= 7) far = Math.min(far, lengthOf([from, [66 + (ci + a + 0.5) * 0.03, 38 - (cj + b + 0.5) * 0.03]]));
  if (far === 99) throw new Error(`no sea near ${from}`);
  for (const reach of [Math.max(9, far * 1.5 + 3), Math.max(16, far * 2.5 + 6)]) {
    const r = await downhill(from, [], reach, open);
    if (r) { const way = round(r.path), i = way.findIndex(open); return i < 0 ? way : way.slice(0, i + 1); } // the search can slip past the first open water and run on for miles
  }
  throw new Error(`no way out to sea from ${from}`);
};
for (let i = 0; i < n; i++) {
  if (next[i] >= 0) continue;
  const t = next[i] > -1e9 ? meta.term[-1 - next[i]] : out.ends[i];
  if (t !== 'A' && t !== 'B') continue;
  const had = out.border[i]?.path, from = had ? had.at(-1) : P[i];
  mouths.push(async () => { const way = await outward(from); if (way) out.border[i] = { path: [...(had ?? []).slice(0, -1), ...way], to: null }; return true; });
}
// the same for rivers that reach the sea in another country, such as the Kaladan
for (const r of Object.values(out.abroad)) if (!out.abroad[r.to] && !r.to.includes('Rann')) mouths.push(async () => { const way = await outward(r.p.at(-1)); if (way) r.p = [...r.p, ...way.slice(1)]; return true; });
await run(mouths, 'mouths');

// 7. From the mouth on to where there is sea on every side.
const ends = new Map();
for (let i = 0; i < n; i++) if (next[i] < 0) ends.set(i, next[i] > -1e9 ? meta.term[-1 - next[i]] : out.ends[i]);
toSea(out, { P, ends, mask });

fs.writeFileSync(new URL('../data/bridges.json', import.meta.url), JSON.stringify(out));
console.log('Saved data/bridges.json. Now run: npm run build');
