// Where two pieces of river data meet, the line sometimes runs past the meeting
// point and comes back over itself. Water does not do that, so cut such spurs out.

/** @typedef {[number, number]} LngLat */
const RAD = Math.PI / 180, STEP = 0.2, CLOSE = 0.35, SHORTEST = 0.6; // km

/** @param {LngLat} a @param {LngLat} b */
const apart = (a, b) => Math.hypot((b[0] - a[0]) * Math.cos(((a[1] + b[1]) / 2) * RAD), b[1] - a[1]) * 111.2;

/**
 * Where one river joins another, the drop may run along the second river on one side and
 * come back on the other, or pass it and return. Cut across at the narrow place instead.
 * Bends inside one river are real and are left alone.
 * @param {LngLat[]} pts @param {number[]} joins @param {(p: LngLat) => number} width widest cut, in km
 */
function shortcuts(pts, joins, width) {
  const at = [0], cuts = [], STEP = 0.25, REACH = 30;
  for (let i = 1; i < pts.length; i++) at[i] = at[i - 1] + apart(pts[i - 1], pts[i]);
  const spot = (k, i) => { // the place k km along, searching from point i
    while (i > 0 && at[i] > k) i--;
    while (i < pts.length - 2 && at[i + 1] < k) i++;
    const f = (k - at[i]) / (at[i + 1] - at[i] || 1), a = pts[i], b = pts[i + 1];
    return /** @type {LngLat} */ ([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
  };
  for (const j of joins) {
    if (j < 1 || j > pts.length - 2) continue;
    const s = at[j], wide = width(pts[j]), up = [], down = [];
    for (let k = 0; k * STEP <= REACH; k++) {
      if (s - k * STEP > 0.05) up.push(spot(s - k * STEP, j));
      if (s + k * STEP < at[at.length - 1] - 0.05) down.push(spot(s + k * STEP, j));
    }
    let best = 0, cut = null;
    for (let a = 2; a < up.length; a++) for (let b = Math.max(2, Math.floor(a * 0.35)); b < Math.min(down.length, a * 2.9); b++) {
      const way = (a + b) * STEP;
      if (way <= best || way < 2) continue;
      const across = apart(up[a], down[b]);
      if (across > wide || way < across * 4.5) continue;
      best = way; cut = { from: s - a * STEP, to: s + b * STEP };
    }
    if (cut) cuts.push(cut);
  }
  if (!cuts.length) return null;
  cuts.sort((a, b) => b.to - b.from - (a.to - a.from));
  const take = [];
  for (const c of cuts) if (take.every(t => c.to < t.from || c.from > t.to)) take.push(c);
  return pts.map((_, i) => i === 0 || i === pts.length - 1 || !take.some(c => at[i] > c.from && at[i] < c.to));
}

/**
 * @param {LngLat[]} pts
 * @param {number[]} [joins] numbers of the points where the water enters another river
 * @param {(p: LngLat) => number} [width]
 * @returns {{ pts: LngLat[], moved: (i: number) => number }} moved gives the new number of an old point
 */
export function cutSpurs(pts, joins = [], width = () => 1.2) {
  let now = pts, was = pts.map((_, i) => i);
  const place = i => { let a = 0, b = was.length; while (a < b) { const m = (a + b) >> 1; if (was[m] < i) a = m + 1; else b = m; } return Math.min(a, was.length - 1); };
  for (let pass = 0; pass < 3 && joins.length; pass++) {
    const keep = shortcuts(now, [...new Set(joins.map(place))], width);
    if (!keep) break;
    now = now.filter((_, i) => keep[i]); was = was.filter((_, i) => keep[i]);
  }
  for (let pass = 0; pass < 4 && now.length > 3; pass++) {
    const at = [0];
    for (let i = 1; i < now.length; i++) at[i] = at[i - 1] + apart(now[i - 1], now[i]);
    const total = at[at.length - 1], even = [];
    for (let k = 0, i = 0; k * STEP < total; k++) {
      while (i < now.length - 2 && at[i + 1] < k * STEP) i++;
      const f = (k * STEP - at[i]) / (at[i + 1] - at[i] || 1), a = now[i], b = now[i + 1];
      even.push(/** @type {LngLat} */ ([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]));
    }
    // a spur is a place from which the way back stays on the way out
    const found = [];
    for (let k = 3; k < even.length - 3; k++) {
      let j = 1;
      while (k - j > 0 && k + j < even.length - 1 && apart(even[k - j], even[k + j]) < CLOSE) j++;
      j--;
      if (j * STEP >= SHORTEST) found.push({ from: (k - j) * STEP, to: (k + j) * STEP });
    }
    if (!found.length) break;
    found.sort((a, b) => b.to - b.from - (a.to - a.from));
    const cuts = [];
    for (const f of found) if (cuts.every(c => f.to < c.from || f.from > c.to)) cuts.push(f);
    cuts.sort((a, b) => a.from - b.from);
    const keep = [], ids = [];
    for (let i = 0, c = 0; i < now.length; i++) {
      while (c < cuts.length && at[i] >= cuts[c].to) c++;
      if (i && i < now.length - 1 && c < cuts.length && at[i] > cuts[c].from) continue;
      keep.push(now[i]); ids.push(was[i]);
    }
    if (keep.length === now.length) break;
    now = keep; was = ids;
  }
  return {
    pts: now,
    moved: place,
  };
}
