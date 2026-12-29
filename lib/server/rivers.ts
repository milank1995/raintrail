import 'server-only';
import fs from 'node:fs';
import path from 'node:path';
import { encode } from '../polyline';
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
  towns: [string, number, number, number][];
}

const COUNTRY: Record<string, string> = {
  ganga: 'Bangladesh', brahmaputra: 'Bangladesh', tista: 'Bangladesh', barak: 'Bangladesh',
  sindhu: 'Pakistan', jhelum: 'Pakistan', chenab: 'Pakistan', ravi: 'Pakistan', sutlej: 'Pakistan',
  manipur: 'Myanmar', kaladan: 'Myanmar', chindwin: 'Myanmar',
};
const DAMS: [string, number, number][] = [
  ['Farakka barrage', 24.8, 87.93], ['Tehri dam', 30.38, 78.48], ['Bhakra dam', 31.41, 76.43], ['Hirakud dam', 21.52, 83.87],
  ['Sardar Sarovar dam', 21.83, 73.75], ['Indira Sagar dam', 22.28, 76.47], ['Srisailam dam', 16.09, 78.9],
  ['Nagarjuna Sagar dam', 16.57, 79.31], ['Mettur dam', 11.8, 77.8], ['KRS dam', 12.42, 76.57], ['Jayakwadi dam', 19.49, 75.37],
  ['Ujjani dam', 18.07, 75.12], ['Gandhi Sagar dam', 24.7, 75.55], ['Tungabhadra dam', 15.27, 76.33], ['Ukai dam', 21.25, 73.59],
];
const FAR: [string, number, number][] = [['Rajshahi, Bangladesh', 24.36, 88.6], ['Chandpur, Bangladesh', 23.23, 90.65], ['Sukkur, Pakistan', 27.7, 68.86], ['Hyderabad, Sindh', 25.38, 68.3]];
const GHAT = [[21, 73.9], [20, 73.6], [19.4, 73.7], [18.75, 73.45], [17.9, 73.7], [17, 73.85], [16.4, 73.95], [15.3, 74.35], [14.5, 74.8], [13.2, 75.25], [12.4, 75.7], [11.4, 76.5], [10.3, 77], [9.6, 77.25], [8.7, 77.35]];
const SMALL = 'Chhoti dhaara';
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
  cached = {
    lng, lat, next, name, rank: file('rank.bin'), names: meta.names, term: meta.term,
    abroad: JSON.parse(file('abroad.json').toString()), height: file('height.bin'), mask: file('mask.bin'),
    towns: JSON.parse(fs.readFileSync(path.join(process.cwd(), 'public', 'towns.json')).toString()),
  };
  return cached;
}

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
  return best < 5 ? name : best < 120 ? `${name} ke paas` : 'Is jagah';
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
  const seaName = sea[0] < 77.55 ? 'Arab Sagar' : 'Bangal ki Khadi';
  const other = seaName === 'Arab Sagar' ? 'Bangal ki Khadi' : 'Arab Sagar';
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

export function inIndia(p: LngLat): boolean { return (maskAt(net(), p) & 2) === 2; }

export function findTrip(p: LngLat, given?: string): Trip | null {
  const w = net(), cos = Math.cos(p[1] * RAD);
  let u = -1, best = 40;
  for (let i = 0; i < w.lng.length; i++) {
    const dy = w.lat[i] - p[1];
    if (dy > 0.36 || dy < -0.36) continue;
    const dx = (w.lng[i] - p[0]) * cos;
    if (dx > 0.36 || dx < -0.36) continue;
    let d = Math.sqrt(dx * dx + dy * dy) * 111.2;
    if (d < 3.2 && w.rank[i] >= 42) d -= 2.3; // a large river a little further away is the better answer
    if (d < best) { best = d; u = i; }
  }
  if (u < 0) return null;

  const name = given || placeName(w, p), pts: LngLat[] = [p];
  const parts: { n: string; i: number }[] = [];
  const enter = (n: string) => { if (parts.at(-1)?.n !== n) parts.push({ n, i: pts.length }); };
  let end = '', endNote = 'Safar poora', country = '';
  for (;;) {
    enter(w.names[w.name[u]]);
    pts.push([w.lng[u], w.lat[u]]);
    const nx = w.next[u];
    if (nx >= 0) { u = nx; continue; }
    const t = w.term[-1 - nx];
    if (Array.isArray(t)) {
      let key = t[1], i = t[2];
      country = COUNTRY[key] ?? '';
      for (;;) {
        const r = w.abroad[key];
        enter(r.n);
        for (let j = i; j < r.p.length; j++) pts.push(r.p[j]);
        const parent = w.abroad[r.to];
        if (!parent) { end = r.to; break; }
        const e = r.p[r.p.length - 1];
        let b = 1e9;
        parent.p.forEach((q, j) => { const d = distance(e, q); if (d < b) { b = d; i = j; } });
        key = r.to;
      }
    } else if (t === 'A') end = 'Arab Sagar';
    else if (t === 'B') { const q = pts[pts.length - 1]; end = q[0] > 92 && q[1] < 15 ? 'Andaman Sagar' : 'Bangal ki Khadi'; }
    else if (t === 'R') { end = 'Kutch ka Rann'; endNote = 'Nadi namak ke registan mein kho gayi'; }
    else { end = 'Registan ki ret'; endNote = 'Paani samudra tak nahi pahuncha'; }
    break;
  }

  const at = new Float64Array(pts.length);
  for (let i = 1; i < pts.length; i++) at[i] = at[i - 1] + distance(pts[i - 1], pts[i]);
  const km = at[pts.length - 1];

  // Keep a river when the drop stays in it for a while, and always the first one.
  const runs = parts.map((q, i) => ({ name: q.n, from: at[q.i], to: i + 1 < parts.length ? at[parts[i + 1].i] : km }));
  let rivers: RiverPart[] = [];
  runs.forEach((q, i) => {
    if (i && q.to - q.from < 9) return;
    const last = rivers.at(-1);
    if (last?.name === q.name) last.to = q.to; else rivers.push({ ...q });
  });
  while (!country && rivers.length > 1 && rivers.at(-1)!.to - rivers.at(-1)!.from < 45 && rivers.at(-2)!.to - rivers.at(-2)!.from > 150) rivers.pop();
  rivers = rivers.map((r, i) => ({ ...r, from: i ? r.from : 0, to: i + 1 < rivers.length ? rivers[i + 1].from : km }));

  const events: TripEvent[] = [{ km: 0, name, note: 'Boond yahan giri', kind: 'start' }];
  rivers.forEach((r, i) => events.push(i
    ? { km: r.from, name: `${rivers[i - 1].name} ab ${r.name} mein mili`, kind: 'join' }
    : { km: at[1], name: r.name === SMALL ? 'Ek chhoti dhaara mein' : `${r.name} mein shaamil`, note: 'Sabse paas ki dhaara', kind: 'join' }));
  if (country) {
    let j = pts.length - 1;
    while (j > 0 && !(maskAt(w, pts[j]) & 2)) j--;
    if (j < pts.length - 2) events.push({ km: at[j], name: 'India ki seema ke paar', note: `${country} ki taraf`, kind: 'border' });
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
  if (end !== 'Registan ki ret') profile[240] = 0;
  return { name, end, endNote, km, path: encode(pts), profile, events, rivers, why: why(w, { start: p, end, rivers }) };
}
