// Where two pieces of river data meet, the line sometimes runs past the meeting
// point and comes back over itself. Water does not do that, so cut such spurs out.

/** @typedef {[number, number]} LngLat */
const RAD = Math.PI / 180, STEP = 0.2, CLOSE = 0.35, SHORTEST = 0.6; // km

/** @param {LngLat} a @param {LngLat} b */
const apart = (a, b) => Math.hypot((b[0] - a[0]) * Math.cos(((a[1] + b[1]) / 2) * RAD), b[1] - a[1]) * 111.2;

/**
 * @param {LngLat[]} pts
 * @returns {{ pts: LngLat[], moved: (i: number) => number }} moved gives the new number of an old point
 */
export function cutSpurs(pts) {
  let now = pts, was = pts.map((_, i) => i);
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
    moved: i => { let a = 0, b = was.length; while (a < b) { const m = (a + b) >> 1; if (was[m] < i) a = m + 1; else b = m; } return Math.min(a, was.length - 1); },
  };
}
