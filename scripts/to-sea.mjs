// The last stretch of every river that reaches the sea, ready made in data/sea-ways.json.
// Each way leaves the river's own line, keeps to the water, goes round islands and
// sandbars, and ends at least 6 km from the nearest land. It was worked out once against
// the detailed OpenStreetMap coastline (© OpenStreetMap contributors, ODbL), because the
// project's own land and sea map has squares of 3 km and cannot show a thin sandbar.
// It also covers three rivers near Kutch that the river data calls "ending in the Rann".

const RAD = Math.PI / 180;
const km = (a, b) => Math.hypot((b[0] - a[0]) * Math.cos(a[1] * RAD), b[1] - a[1]) * 111.2;

/**
 * @param {any} out bridges.json, changed in place
 * @param {{ border: Record<string, [number, number][]>, abroad: Record<string, [number, number][]> }} ways
 * @param {[number, number][]} P every river point; each way must start where its river ends
 */
export function toSea(out, ways, P) {
  let rivers = 0, big = 0;
  for (const [i, path] of Object.entries(ways.border)) {
    if (km(P[+i], path[0]) > 0.05) { console.log(`river point ${i}: the way to the sea starts elsewhere, skipped`); continue; }
    out.border[i] = { path, to: null }; rivers++;
  }
  for (const [key, way] of Object.entries(ways.abroad)) {
    const p = out.abroad[key]?.p; if (!p) { console.log(`${key}: not found`); continue; }
    let k = 0, least = 1e9;
    p.forEach((q, i) => { const d = km(q, way[0]); if (d <= least) { least = d; k = i; } });
    out.abroad[key].p = [...p.slice(0, k), ...way]; big++;
  }
  console.log(`to the open sea: ${rivers} of ${Object.keys(ways.border).length} rivers, ${big} of ${Object.keys(ways.abroad).length} longer ones`);
}
