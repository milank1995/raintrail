// Everything outside India as one shape: public/outside.json, made from the state borders.
import fs from 'node:fs';

const rings = JSON.parse(fs.readFileSync('public/states.json')).features.flatMap(f => f.geometry.coordinates);
const key = p => p.join(), segments = new Map();
// a border between two states is there twice, the outer border only once
for (const r of rings) for (let i = 1; i < r.length; i++) {
  if (key(r[i - 1]) === key(r[i])) continue;
  const k = [key(r[i - 1]), key(r[i])].sort().join('|');
  if (segments.has(k)) segments.set(k, null); else segments.set(k, [r[i - 1], r[i]]);
}
const at = new Map();
for (const s of segments.values()) if (s) for (const p of s) at.set(key(p), [...(at.get(key(p)) ?? []), s]);

const used = new Set(), outer = [];
let open = 0;
for (const s of segments.values()) {
  if (!s || used.has(s)) continue;
  used.add(s);
  const ring = [...s];
  for (;;) {
    const end = ring[ring.length - 1];
    const next = at.get(key(end)).find(t => !used.has(t));
    if (!next || key(end) === key(ring[0])) break;
    used.add(next);
    ring.push(key(next[0]) === key(end) ? next[1] : next[0]);
  }
  if (key(ring[0]) === key(ring[ring.length - 1])) outer.push(ring); else open++;
}
const area = r => Math.abs(r.reduce((a, p, i) => { const q = r[(i + 1) % r.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0) / 2);
const inside = (p, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > p[1] !== r[j][1] > p[1] && p[0] < ((r[j][0] - r[i][0]) * (p[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
outer.sort((a, b) => area(b) - area(a));
// gaps between two states are not outside
const india = outer.filter((r, i) => !outer.slice(0, i).some(big => inside(r[0], big)));
const world = [[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]];
fs.writeFileSync('public/outside.json', JSON.stringify({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [world, ...india] } }));

// compare with the mask that the server uses
const mask = fs.readFileSync('data/mask.bin');
let same = 0, all = 0;
for (let j = 0; j < 1100; j += 4) for (let i = 0; i < 1066; i += 4) {
  const p = [66 + (i + 0.5) * 0.03, 38 - (j + 0.5) * 0.03], a = (mask[j * 1066 + i] & 2) === 2;
  if (!a && !india.some(r => inside(p, r))) continue;
  all++; if (a && india.some(r => inside(p, r))) same++;
}
console.log({ rings: india.length, open, largest: india.slice(0, 4).map(r => +area(r).toFixed(2)), dropped: outer.length - india.length, matchesMask: `${((same / all) * 100).toFixed(1)}%`, KB: Math.round(fs.statSync('public/outside.json').size / 1e3) });
