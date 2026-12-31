import 'server-only';
import fs from 'node:fs';
import path from 'node:path';
import { ANDAMAN, ARABIAN, BENGAL, DESERT, RANN, SMALL, UNKNOWN, The, english, near, the } from '../names';
import { encode } from '../polyline';
import { downhill, lengthOf } from './downhill.mjs';
import { inSea, offshore, outToSea } from './coast';
import { cutSpurs } from './spurs.mjs';
import type { LngLat, Trip, TripEvent, RiverPart, Why } from '../types';

/*
 * The network is a set of chains, each stored from its mouth to its source.
 * Downstream of point i is i - 1; the first point of a chain hands over to a
 * point of its parent chain, or to a terminal: a sea, the Rann, dry land, or a
 * river outside India (abroad.json).
 */
type Terminal = 'A' | 'B' | 'R' | 'D' | ['T', string, number];
interface Meta { v: number; names: string[]; chains: number[]; name: number[]; term: Terminal[] }
interface Abroad { n: string; to: string; p: LngLat[] }
interface Net {
  lng: Float64Array; lat: Float64Array; next: Int32Array; name: Uint16Array; rank: Buffer;
  names: string[]; term: Terminal[]; abroad: Record<string, Abroad>; height: Buffer; mask: Buffer;
  towns: [string, number, number, number][]; bridges: Bridges;
}
/** Valleys that replace straight joins; made by scripts/fix-gaps.mjs. */
interface Bridges { inside: Record<number, LngLat[]>; border: Record<number, { path: LngLat[]; to: [string, number] | null }>; abroad?: Record<string, Abroad>; links?: Record<number, { to: number; path: LngLat[] }>;
  /** Rivers that run the other way than first guessed: ranges, single points, and new ends. */
  back?: [number, number][]; turn?: [number, number][]; ends?: Record<number, Terminal> }

const COUNTRY: Record<string, string> = {
  ganga: 'Bangladesh', brahmaputra: 'Bangladesh', tista: 'Bangladesh', barak: 'Bangladesh',
  sindhu: 'Pakistan', jhelum: 'Pakistan', chenab: 'Pakistan', ravi: 'Pakistan', sutlej: 'Pakistan',
  manipur: 'Myanmar', kaladan: 'Myanmar', chindwin: 'Myanmar',
};
const DAMS: [string, number, number][] = [
  ['Farakka Barrage', 24.8, 87.93], ['Tehri Dam', 30.38, 78.48], ['Bhakra Dam', 31.41, 76.43], ['Hirakud Dam', 21.52, 83.87],
  ['Sardar Sarovar Dam', 21.83, 73.75], ['Indira Sagar Dam', 22.28, 76.47], ['Srisailam Dam', 16.09, 78.9],
  ['Nagarjuna Sagar Dam', 16.57, 79.31], ['Mettur Dam', 11.8, 77.8], ['KRS Dam', 12.42, 76.57], ['Jayakwadi Dam', 19.49, 75.37],
  ['Ujjani Dam', 18.07, 75.12], ['Gandhi Sagar Dam', 24.7, 75.55], ['Tungabhadra Dam', 15.27, 76.33], ['Ukai Dam', 21.25, 73.59],
];
const FAR: [string, number, number][] = [['Rajshahi, Bangladesh', 24.36, 88.6], ['Chandpur, Bangladesh', 23.23, 90.65], ['Sukkur, Pakistan', 27.7, 68.86], ['Hyderabad, Sindh', 25.38, 68.3]];
const GHAT = [[21, 73.9], [20, 73.6], [19.4, 73.7], [18.75, 73.45], [17.9, 73.7], [17, 73.85], [16.4, 73.95], [15.3, 74.35], [14.5, 74.8], [13.2, 75.25], [12.4, 75.7], [11.4, 76.5], [10.3, 77], [9.6, 77.25], [8.7, 77.35]];
const BIG = 5.5; // log10 of the population, so about 3 lakh people

let cached: Net | null = null;
function net(): Net {
  if (cached) return cached;
  const file = (n: string) => fs.readFileSync(path.join(process.cwd(), 'data', n));
  const meta = JSON.parse(file('rivers.json').toString()) as Meta;
  const bin = file('rivers.bin');
  const n = meta.v, lng = new Float64Array(n), lat = new Float64Array(n), next = new Int32Array(n), name = new Uint16Array(n);
  let k = 0, x = 0, y = 0;
  const take = () => { let r = 0, m = 1, c: number; do { c = bin[k++]; r += (c & 127) * m; m *= 128; } while (c > 127); return r & 1 ? -(r + 1) / 2 : r / 2; };
  for (let i = 0; i < n; i++) { x += take(); y += take(); lng[i] = x / 1e5; lat[i] = y / 1e5; next[i] = i - 1; }
  for (let c = 0, o = 0; c < meta.chains.length; c += 2) { next[o] = meta.chains[c + 1]; o += meta.chains[c]; }
  // terminals are stored as -1 - index; keep them negative, but apart from "point 0"
  for (let i = 0, at = 0; i < meta.name.length; i += 2) {
    at += meta.name[i];
    name.fill(meta.name[i + 1], at, i + 2 < meta.name.length ? at + meta.name[i + 2] : n);
  }
  const made = path.join(process.cwd(), 'data', 'bridges.json');
  const bridges: Bridges = fs.existsSync(made) ? JSON.parse(fs.readFileSync(made).toString()) : { inside: {}, border: {} };
  for (const [a, b] of bridges.back ?? []) for (let i = a; i <= b; i++) next[i] = i + 1;
  for (const [i, j] of bridges.turn ?? []) next[i] = j;
  for (const [i, t] of Object.entries(bridges.ends ?? {})) { meta.term.push(t); next[+i] = -meta.term.length; }
  // rivers whose last stretch is missing from the data
  for (const [i, l] of Object.entries(bridges.links ?? {})) {
    next[+i] = l.to;
    bridges.inside[+i] = l.path;
  }
  cached = {
    bridges,
    lng, lat, next, name, rank: file('rank.bin'), names: meta.names.map(english), term: meta.term,
    abroad: bridges.abroad ?? JSON.parse(file('abroad.json').toString()), height: file('height.bin'), mask: file('mask.bin'),
    towns: JSON.parse(fs.readFileSync(path.join(process.cwd(), 'public', 'towns.json')).toString()),
  };
  return cached;
}

/** Reads the river data ahead of the first question. */
export function warm() { net(); }

const RAD = Math.PI / 180;
export function distance(a: LngLat, b: LngLat): number {
  const dx = (b[0] - a[0]) * Math.cos(((a[1] + b[1]) / 2) * RAD), dy = b[1] - a[1];
  return Math.hypot(dx, dy) * 111.2;
}

const MW = 1066, MH = 1100, STEP = 0.03;
function maskAt(net: Net, p: LngLat): number {
  const i = Math.floor((p[0] - 66) / STEP), j = Math.floor((38 - p[1]) / STEP);
  return i < 0 || j < 0 || i >= MW || j >= MH ? 0 : net.mask[j * MW + i];
}

/** Coarse height in metres, from a 300 x 300 grid in Web Mercator. */
function heightAt(net: Net, p: LngLat): number {
  const N = 300, X = 20.9385 * p[0] - 1427.82, Y = 838.15 - (20.9882 * Math.log(Math.tan(Math.PI / 4 + (p[1] * RAD) / 2))) / RAD;
  const u = Math.max(0, Math.min(N - 1.001, ((X + 60) / 720) * (N - 1))), v = Math.max(0, Math.min(N - 1.001, ((Y - 20) / 720) * (N - 1)));
  const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, q = j * N + i, h = net.height;
  const g = (h[q] * (1 - a) + h[q + 1] * a) * (1 - b) + (h[q + N] * (1 - a) + h[q + N + 1] * a) * b;
  return Math.max(0, (g - 23.5) * 29.3);
}

function placeName(net: Net, p: LngLat): string {
  let best = 1e9, name = '';
  for (const t of net.towns) {
    const d = distance(p, [t[2], t[3]]) - (t[1] > 5 ? 3 : 0);
    if (d < best) { best = d; name = t[0]; }
  }
  return best < 5 ? name : best < 120 ? near(name) : UNKNOWN;
}

function why(net: Net, trip: { start: LngLat; end: string; rivers: RiverPart[] }): Why | null {
  const p = trip.start;
  let best = 1e9, sea: LngLat | null = null;
  const water = (x: number, y: number) => maskAt(net, [x, y]) === 0;
  for (let y = 7; y < 26; y += 0.12) for (let x = 67; x < 93; x += 0.12) {
    const d = distance(p, [x, y]);
    if (d < best && water(x, y) && water(x + 0.2, y) && water(x - 0.2, y) && water(x, y + 0.2) && water(x, y - 0.2)) { best = d; sea = [x, y]; }
  }
  if (!sea) return null;
  const seaName = sea[0] < 77.55 ? ARABIAN : BENGAL;
  const other = seaName === ARABIAN ? BENGAL : ARABIAN;
  if (trip.end !== other || !trip.rivers.length) return null;
  const mix = (a: LngLat, b: LngLat, t: number): LngLat => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  let t = 0;
  while (t < 1 && maskAt(net, mix(sea, p, t)) === 0) t += 0.004;
  const coast = mix(sea, p, t), n = 80, line = Array.from({ length: n + 1 }, (_, i) => mix(coast, p, i / n));
  const section = line.map(q => Math.round(heightAt(net, q)));
  const ridge = section.indexOf(Math.max(...section)), r = line[ridge];
  return {
    sea: seaName, nearKm: Math.round(distance(coast, p)), section, ridge, coast,
    sahyadri: GHAT.some(([la, lo]) => Math.abs(r[1] - la) < 0.7 && Math.abs(r[0] - lo) < 0.55),
  };
}

/** The outline is made of 3 km squares, so a listed town on the coast or border may fall one square outside it. */
export function inIndia(p: LngLat): boolean {
  const w = net();
  if (maskAt(w, p) & 2) return true;
  const beside = [-STEP, 0, STEP].some(x => [-STEP, 0, STEP].some(y => maskAt(w, [p[0] + x, p[1] + y]) & 2));
  return beside && w.towns.some(t => distance(p, [t[2], t[3]]) < 1);
}

/** Where a way enters the sea and then follows the shore for 2.5 km or more; -1 when it does not. Creeks and river mouths do not count. */
function intoSea(w: Net, way: LngLat[]): number {
  const coast = (q: LngLat) => [-STEP, 0, STEP].some(x => [-STEP, 0, STEP].some(y => maskAt(w, [q[0] + x, q[1] + y]) === 0));
  const beach = (q: LngLat) => [-0.0025, 0, 0.0025].some(x => [-0.0025, 0, 0.0025].some(y => inSea([q[0] + x, q[1] + y]))); // in the water, or at its edge
  // the share of the next `km` for which `test` holds, or 0 when the way ends before that
  const share = (k: number, km: number, test: (q: LngLat) => boolean) => {
    let all = 0, wet = 0;
    for (let i = k + 1; i < way.length && all < km; i++) { const d = distance(way[i - 1], way[i]); all += d; if (test(way[i])) wet += d; }
    return all >= km ? wet / all : 0;
  };
  for (let k = 0; k < way.length; k++) {
    if (!coast(way[k])) continue;
    if (inSea(way[k]) && share(k, 2.5, beach) > 0.8) return k;
    if (offshore(way[k]) && share(k, 3, q => offshore(q) > 0) > 0.7) return k; // the coarser map, for a way that also cuts a corner of the land
  }
  return -1;
}

/** The rivers of the network around a place, as pieces that water can join. */
function* pieces(w: Net, p: LngLat, km: number) {
  const dy = km / 111.2, dx = dy / Math.cos(p[1] * RAD);
  for (let i = 0; i < w.lng.length; i++) {
    if (Math.abs(w.lat[i] - p[1]) > dy || Math.abs(w.lng[i] - p[0]) > dx) continue;
    const j = w.next[i], a: LngLat = [w.lng[i], w.lat[i]];
    yield { id: i, a, b: j >= 0 && !w.bridges.inside[i] ? ([w.lng[j], w.lat[j]] as LngLat) : a };
  }
}

/** The sea at a place on the coast. */
const seaAt = (q: LngLat) => q[0] < 77.55 ? ARABIAN : q[0] > 92 && q[1] < 15 ? ANDAMAN : BENGAL;

/** `sure` is false when terrain could not be read and a straight line was used instead. */
export async function findTrip(p: LngLat, given?: string): Promise<{ trip: Trip; sure: boolean } | null> {
  const w = net(), cos = Math.cos(p[1] * RAD);
  let u = -1, best = 60, direct = 60;
  for (let i = 0; i < w.lng.length; i++) {
    const dy = w.lat[i] - p[1];
    if (dy > 0.54 || dy < -0.54) continue;
    const dx = (w.lng[i] - p[0]) * cos;
    if (dx > 0.54 || dx < -0.54) continue;
    let d = Math.sqrt(dx * dx + dy * dy) * 111.2;
    const real = d;
    if (d < 3.2 && w.rank[i] >= 42) d -= 2.3; // a large river a little further away is the better answer
    if (d < best) { best = d; direct = real; u = i; }
  }

  // Not beside a river: let the terrain decide which valley, and so which river, the water takes.
  let lead: LngLat[] = [], sure = true, sea = false; // `sea`: the drop runs straight into the sea
  if (u < 0) {
    // an island or a headland without a river: down to the shore, when that is close
    try {
      const way = await downhill(p, [], 14, q => offshore(q) >= 0.7), out = way && outToSea(way.path[way.path.length - 1]);
      if (!out) return null;
      lead = [...way!.path.slice(1), ...out.slice(1)]; sea = true;
    } catch { return null; }
  } else if (direct > 2 && !(w.rank[u] >= 42 && direct < 3.2)) {
    try {
      const reach = Math.max(6, direct * 2.2), way = await downhill(p, pieces(w, p, reach * 1.1), reach);
      if (way && lengthOf(way.path) < direct * 9 + 12) { lead = way.path.slice(1); u = way.id; }
      // Water that has reached the sea does not run along the coast and up into a river mouth.
      const k = intoSea(w, lead), out = k >= 0 ? outToSea(lead[k]) : null;
      // in a long estuary, such as the Hooghly's, the river is still the better answer
      if (out && lengthOf(out) < 22) { lead = [...lead.slice(0, k), ...out]; sea = true; }
    } catch { sure = false; }
  }

  const name = given || placeName(w, p), raw: LngLat[] = [p], joins: number[] = [];
  let mouth = -1; // where the river's own line ends and the way out to sea begins
  const parts: { n: string; i: number }[] = [];
  const enter = (n: string) => { if (parts.at(-1)?.n !== n) parts.push({ n, i: raw.length }); };
  let end = '', endNote = 'Journey complete', country = '';
  if (sea || (lead.length && lengthOf([p, ...lead]) > 4)) enter(SMALL);
  raw.push(...lead);
  joins.push(raw.length); // where the water enters another river
  if (sea) end = seaAt(raw[raw.length - 1]);
  else for (;;) {
    enter(w.names[w.name[u]]);
    raw.push([w.lng[u], w.lat[u]]);
    const nx = w.next[u];
    if (nx >= 0) { const valley = w.bridges.inside[u]; if (valley) raw.push(...valley.slice(1, -1)); if (nx !== u - 1 && nx !== u + 1) joins.push(raw.length); u = nx; continue; }
    const t = w.term[-1 - nx], border = w.bridges.border[u];
    if (border && !border.to) mouth = raw.length - 1;
    if (border) { joins.push(raw.length); raw.push(...border.path.slice(1)); joins.push(raw.length); }
    // a way on to the open sea; a river that ends at a sea is named below, by its own sea
    if (border && !border.to && t !== 'A' && t !== 'B') end = seaAt(raw[raw.length - 1]);
    else if (Array.isArray(t)) {
      let key = border?.to?.[0] ?? t[1], i = border?.to?.[1] ?? t[2];
      country = COUNTRY[key] ?? '';
      for (;;) {
        const r = w.abroad[key];
        enter(english(r.n));
        joins.push(raw.length);
        for (let j = i; j < r.p.length; j++) raw.push(r.p[j]);
        const parent = w.abroad[r.to];
        if (!parent) { end = english(r.to); break; }
        const e = r.p[r.p.length - 1];
        let b = 1e9;
        parent.p.forEach((q, j) => { const d = distance(e, q); if (d < b) { b = d; i = j; } });
        key = r.to;
      }
    } else if (t === 'A') end = ARABIAN;
    else if (t === 'B') { const q = raw[raw.length - 1]; end = q[0] > 92 && q[1] < 15 ? ANDAMAN : BENGAL; }
    else if (t === 'R') { end = RANN; endNote = 'The river fades away in the salt desert'; }
    else { end = DESERT; endNote = 'The water never reaches the sea'; }
    break;
  }

  // where two pieces of data meet, the line may run past and come back over itself
  const { pts, moved } = cutSpurs(raw, joins, q => (heightAt(w, q) > 700 ? 0.5 : 1.2)); // narrower in the hills, so as not to cross a ridge
  for (const q of parts) q.i = moved(q.i);
  if (mouth >= 0) mouth = moved(mouth);

  const at = new Float64Array(pts.length);
  for (let i = 1; i < pts.length; i++) at[i] = at[i - 1] + distance(pts[i - 1], pts[i]);
  const km = at[pts.length - 1];

  // Keep a river when the drop stays in it for a while, and always the first one.
  const runs = parts.map((q, i) => ({ name: q.n, from: at[q.i], to: i + 1 < parts.length ? at[parts[i + 1].i] : km }));
  const shore = mouth >= 0 ? at[mouth] : km;
  let rivers: RiverPart[] = [];
  runs.forEach((q, i) => {
    if (i && Math.min(q.to, shore) - q.from < 9) return; // the way out to sea does not make a creek a river
    const last = rivers.at(-1);
    if (last?.name === q.name) last.to = q.to; else rivers.push({ ...q });
  });
  while (!country && rivers.length > 1 && Math.min(rivers.at(-1)!.to, shore) - rivers.at(-1)!.from < 45 && rivers.at(-2)!.to - rivers.at(-2)!.from > 150) rivers.pop();
  rivers = rivers.map((r, i) => ({ ...r, from: i ? r.from : 0, to: i + 1 < rivers.length ? rivers[i + 1].from : km }));

  const events: TripEvent[] = [{ km: 0, name, note: 'The drop falls here', kind: 'start' }];
  rivers.forEach((r, i) => events.push(i
    ? { km: r.from, name: `${The(rivers[i - 1].name)} meets ${the(r.name)}`, kind: 'join' }
    : { km: r.name === SMALL ? 0.01 : at[parts[0].i], name: `Joins ${the(r.name)}`, note: 'The nearest stream', kind: 'join' }));
  if (country) {
    let j = pts.length - 1;
    while (j > 0 && !(maskAt(w, pts[j]) & 2)) j--;
    if (j < pts.length - 2) events.push({ km: at[j], name: 'Leaves India', note: `Into ${country}`, kind: 'border' });
  }
  // Towns close to the water, large ones first, spaced out along the way.
  const cell = new Map<string, number[]>();
  pts.forEach((q, i) => { const c = `${Math.floor(q[0] * 5)},${Math.floor(q[1] * 5)}`; (cell.get(c) ?? cell.set(c, []).get(c)!).push(i); });
  const nearest = (q: LngLat, max: number) => {
    let b = max, k = -1;
    for (let a = -1; a < 2; a++) for (let c = -1; c < 2; c++) for (const i of cell.get(`${Math.floor(q[0] * 5) + a},${Math.floor(q[1] * 5) + c}`) ?? []) { const d = distance(q, pts[i]); if (d < b) { b = d; k = i; } }
    return k;
  };
  const gap = Math.max(18, km / 22), used: number[] = [0];
  const place = (n: string, q: LngLat, max: number, kind: EventKind, force = false, big = false) => {
    const i = nearest(q, max);
    if (i < 0 || at[i] < 4 || km - at[i] < 6 || n === name || (!force && used.some(v => Math.abs(v - at[i]) < gap))) return;
    used.push(at[i]); events.push({ km: at[i], name: n, kind, ...(big && { big }) });
  };
  type EventKind = TripEvent['kind'];
  for (const [n, la, lo] of DAMS) place(n, [lo, la], 9, 'dam', true);
  for (const [n, la, lo] of FAR) place(n, [lo, la], 12, 'town', true);
  for (const t of [...w.towns].sort((a, b) => b[1] - a[1])) if (t[1] > 4.2) place(t[0], [t[2], t[3]], 7, 'town', false, t[1] >= BIG);
  events.push({ km, name: end, note: endNote, kind: 'end' });
  events.sort((a, b) => a.km - b.km);

  const profile: number[] = [];
  for (let i = 0, j = 0; i <= 240; i++) {
    const d = (km * i) / 240;
    while (j < pts.length - 2 && at[j + 1] < d) j++;
    const h = heightAt(w, pts[j]);
    profile.push(Math.round(i ? Math.min(h, profile[i - 1]) : h)); // a river never climbs
  }
  if (end !== DESERT) profile[240] = 0;
  return { sure, trip: { name, end, endNote, km, path: encode(pts), profile, events, rivers, why: why(w, { start: p, end, rivers }) } };
}
