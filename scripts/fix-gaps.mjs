// Replaces the straight joins in the river data with real valleys.
// Run once: npm run gaps      Writes data/bridges.json, which the app then uses.
import fs from 'node:fs';
import { downhill, lengthOf } from '../lib/server/downhill.mjs';

const read = f => fs.readFileSync(new URL(`../data/${f}`, import.meta.url));
const meta = JSON.parse(read('rivers.json')), abroad = JSON.parse(read('abroad.json')), gaps = JSON.parse(read('gaps.json')), bin = read('rivers.bin'), mask = read('mask.bin');
const n = meta.v, P = new Array(n), next = new Int32Array(n);
let k = 0, x = 0, y = 0;
const take = () => { let r = 0, m = 1, c; do { c = bin[k++]; r += (c & 127) * m; m *= 128; } while (c > 127); return r & 1 ? -(r + 1) / 2 : r / 2; };
for (let i = 0; i < n; i++) { x += take(); y += take(); P[i] = [x / 1e5, y / 1e5]; next[i] = i - 1; }
for (let c = 0, o = 0; c < meta.chains.length; c += 2) { next[o] = meta.chains[c + 1]; o += meta.chains[c]; }
const sea = p => { const i = Math.floor((p[0] - 66) / 0.03), j = Math.floor((38 - p[1]) / 0.03); return i >= 0 && j >= 0 && i < 1066 && j < 1100 && mask[j * 1066 + i] === 0; };
const round = p => p.map(q => q.map(v => Math.round(v * 1e5) / 1e5));

const run = async (jobs, label) => {
  let done = 0, failed = 0, at = 0;
  const worker = async () => { while (at < jobs.length) { const j = jobs[at++]; try { if (!(await j())) failed++; } catch (e) { failed++; if (failed < 4) console.log(String(e)); } if (++done % 25 === 0) console.log(`${label}: ${done} / ${jobs.length}`); } };
  await Promise.all([worker(), worker(), worker()]);
  console.log(`${label}: ${jobs.length - failed} fixed, ${failed} kept as they were`);
};
const out = { inside: {}, border: {}, abroad: {} };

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
// every piece of those rivers, numbered so that a join can be found again
const pieces = [], where = [];
for (const [key, r] of Object.entries(abroad)) for (let i = 1; i < r.p.length; i++) { pieces.push({ id: where.length, a: r.p[i - 1], b: r.p[i] }); where.push([key, i]); }

const jobs = [];
for (const i of gaps) jobs.push(async () => {
  const a = P[i], b = P[next[i]], gap = lengthOf([a, b]), r = await downhill(a, [{ id: 1, a: b, b }], Math.max(5, gap * 1.8));
  if (r && lengthOf(r.path) < gap * 5 + 8) { out.inside[i] = round(r.path); return true; }
});
for (let i = 0; i < n; i++) {
  const t = next[i] < 0 && meta.term[-1 - next[i]];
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
fs.writeFileSync(new URL('../data/bridges.json', import.meta.url), JSON.stringify(out));
console.log('Saved data/bridges.json. Now run: npm run build');
