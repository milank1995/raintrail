// Cuts the river network into vector tiles: public/tiles/{z}/{x}/{y}.pbf
import fs from 'node:fs';
import geojsonvt from 'geojson-vt';
import vtpbf from 'vt-pbf';

const meta = JSON.parse(fs.readFileSync('data/rivers.json'));
const bin = fs.readFileSync('data/rivers.bin');
const rank = fs.readFileSync('data/rank.bin');
let k = 0, x = 0, y = 0;
const next = () => { let r = 0, m = 1, c; do { c = bin[k++]; r += (c & 127) * m; m *= 128; } while (c > 127); return r & 1 ? -(r + 1) / 2 : r / 2; };
const P = new Array(meta.v);
for (let i = 0; i < meta.v; i++) { x += next(); y += next(); P[i] = [x / 1e5, y / 1e5]; }
const nameAt = new Uint32Array(meta.v);
for (let i = 0, at = 0; i < meta.name.length; i += 2) { at += meta.name[i]; nameAt.fill(meta.name[i + 1], at, i + 2 < meta.name.length ? at + meta.name[i + 2] : meta.v); }

// One feature per stretch with the same name and similar size, so lines can taper upstream.
const features = [];
let o = 0;
for (let c = 0; c < meta.chains.length; c += 2) {
  const n = meta.chains[c], parent = meta.chains[c + 1];
  let a = o; const end = o + n;
  while (a < end) {
    let b = a + 1; const band = rank[a] >> 2;
    while (b < end && nameAt[b] === nameAt[a] && rank[b] >> 2 === band) b++;
    const line = P.slice(a, Math.min(end, b + 1));
    if (a === o && parent >= 0) line.unshift(P[parent]);
    if (line.length > 1) {
      const name = meta.names[nameAt[a]];
      // stored mouth to source; reversed so that the line runs downstream
      features.push({ type: 'Feature', properties: { r: rank[a], ...(name === 'Chhoti dhaara' ? {} : { n: name }) }, geometry: { type: 'LineString', coordinates: line.reverse() } });
    }
    a = b;
  }
  o = end;
}
const MIN = { 3: 48, 4: 44, 5: 38, 6: 32, 7: 25, 8: 16, 9: 0 };
fs.rmSync('public/tiles', { recursive: true, force: true });
let files = 0, bytes = 0, big = 0;
for (let z = 3; z <= 9; z++) {
  const index = new geojsonvt({ type: 'FeatureCollection', features: features.filter(f => f.properties.r >= MIN[z]) }, { maxZoom: z, indexMaxZoom: z, indexMaxPoints: 0, tolerance: z === 9 ? 1.5 : 4, buffer: 48 });
  for (const t of index.tileCoords) {
    if (t.z !== z) continue;
    const tile = index.getTile(t.z, t.x, t.y);
    if (!tile?.features.length) continue;
    const buf = Buffer.from(vtpbf.fromGeojsonVt({ rivers: tile }, { version: 2 }));
    fs.mkdirSync(`public/tiles/${z}/${t.x}`, { recursive: true });
    fs.writeFileSync(`public/tiles/${z}/${t.x}/${t.y}.pbf`, buf);
    files++; bytes += buf.length; big = Math.max(big, buf.length);
  }
}
console.log({ features: features.length, files, MB: (bytes / 1e6).toFixed(1), biggestKB: Math.round(big / 1e3) });
