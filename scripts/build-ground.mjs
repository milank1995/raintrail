// Saves the few satellite tiles that the opening map needs in public/ground, so that they come
// from our own site, close to the visitor, instead of from Europe. Run: npm run ground
// Sentinel-2 cloudless by EOX IT Services GmbH (modified Copernicus Sentinel data 2016), CC BY 4.0.
import fs from 'node:fs';
import { GROUND } from '../lib/ground.mjs';

const col = (lng, z) => Math.floor(((lng + 180) / 360) * 2 ** z);
const row = (lat, z) => Math.floor(((1 - Math.log(Math.tan((lat * Math.PI) / 180) + 1 / Math.cos((lat * Math.PI) / 180)) / Math.PI) / 2) * 2 ** z);
const [w, s, e, n] = GROUND.box, jobs = [];
for (let z = GROUND.from; z <= GROUND.to; z++) for (let x = col(w, z); x <= col(e, z); x++) for (let y = row(n, z); y <= row(s, z); y++) jobs.push([z, y, x]);
let bytes = 0, had = 0; const all = jobs.length, failed = [];
await Promise.all(Array.from({ length: 4 }, async () => { // four at a time, to be kind to a free service
  for (let j; (j = jobs.pop());) {
    const [z, y, x] = j, file = `public/ground/${z}/${y}/${x}.jpg`;
    if (fs.existsSync(file)) { had++; bytes += fs.statSync(file).size; continue; }
    for (let tries = 0; ; tries++) {
      try {
        const r = await fetch(`https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/${z}/${y}/${x}.jpg`);
        if (!r.ok || !r.headers.get('content-type')?.startsWith('image/')) throw new Error(`${r.status}`);
        const b = Buffer.from(await r.arrayBuffer());
        fs.mkdirSync(`public/ground/${z}/${y}`, { recursive: true }); fs.writeFileSync(file, b); bytes += b.length;
        break;
      } catch (err) { if (tries === 3) { failed.push(`${file}: ${err.message}`); break; } await new Promise(ok => setTimeout(ok, 1000 * (tries + 1))); }
    }
  }
}));
console.log(`${all - failed.length} of ${all} tiles (${had} were there), ${(bytes / 1e6).toFixed(1)} MB`);
if (failed.length) { console.log(failed.join('\n')); process.exit(1); }
