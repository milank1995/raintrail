import type { Map as MapLibre } from 'maplibre-gl';
import type { LngLat, Trip } from './types';
import { EXAGGERATION, SATELLITE, TERRAIN, wetUntil } from './mapStyle';

const RAD = Math.PI / 180;
const PITCH = 70, STEEP_PITCH = 48; // on the plains, and among high mountains
const STEEP_ZOOM = 9.6;     // never higher up than this among high mountains
const FLAT = 300, STEEP = 1500; // metres between the lowest and highest ground nearby
const NEARBY = 7;           // km around the drop that count as nearby
const TURN = 60, RISE = 1;  // most the camera may turn (degrees) and zoom (levels) in a second
const REPAINT = 200;        // ms between moves of the blue water; more often costs frames
const LOW = 12, HIGH = 8.7; // zoom at the stops, and on the long stretches between them
const SLOW = 3;             // km/s at LOW; doubles with each zoom level up
const CLIMB = 0.45;         // zoom levels per second
const PATIENCE = 1.5;       // seconds a tile may be missing before the ride slows
const SLOWEST = 0.6;        // share of the planned speed to keep while waiting
const LOFT = 4;             // from this speed on, fly higher instead of passing the ground faster
const HOLD = 6;             // km to stay low on either side of a stop
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const ease = (t: number) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const turn = (from: number, to: number) => ((to - from + 540) % 360) - 180;

/** Three box blurs come close to a Gaussian and cost the same for any radius. */
function smooth(v: Float64Array, radius: number): Float64Array {
  let a = v;
  const n = v.length, r = Math.max(1, Math.round(radius));
  for (let pass = 0; pass < 3; pass++) {
    const b = new Float64Array(n);
    let sum = 0;
    for (let i = -r; i <= r; i++) sum += a[clamp(i, 0, n - 1)];
    for (let i = 0; i < n; i++) { b[i] = sum / (2 * r + 1); sum += a[Math.min(n - 1, i + r + 1)] - a[Math.max(0, i - r)]; }
    a = b;
  }
  return a;
}

/**
 * Flies the camera along a river.
 *
 * A river line bends every few hundred metres, and a camera that follows it
 * exactly shakes. So the drop runs on the true line, while the camera runs on a
 * heavily smoothed copy, looks at a bearing taken from an even smoother one,
 * and takes its height from the ground through a slow filter. No map animation
 * is used: every frame places the camera once.
 */
export class Ride {
  readonly km: number;
  readonly seconds: number;
  position = 0;            // km from the start
  speed = 1;
  playing = false;
  following = true;
  flat = false;            // seen from straight above
  photo = true;            // the satellite picture is in use, so load it ahead
  private step: number;
  private line: [Float64Array, Float64Array];
  private share: Float64Array; // of the drawn line's length at each sample, as the map measures it
  private track: [Float64Array, Float64Array];
  private heading: Float64Array;
  private level: Float64Array; // zoom at each sample
  private time: Float64Array;  // seconds needed to reach each sample
  private clock = 0;
  private rate = 1;        // how fast the clock runs
  private painted = 0;     // when the blue water was last moved
  private stale = false;   // the water has yet to catch up with a drag
  private bearing: number;
  private ground: number | null = null;
  private zoom = LOW;
  private pitch = PITCH;
  private relief = 0;      // 0 on the plains to 1 among high mountains, as last measured
  private steep = 0;       // the same, blended over time
  private measured = 0;    // when the ground was last measured
  private frame = 0;
  private last = 0;
  private asked = new Set<string>();
  private pending = 0;
  private slow = 0;        // seconds for which the frame rate has stayed low
  private frameTime = 1 / 60;
  private flow = 1;        // share of the planned speed, lower while tiles are missing
  private missing = 0;     // seconds for which tiles have been missing
  private rest = 0;
  private settled = false;
  private ratio: number;

  constructor(private map: MapLibre, trip: Trip, path: LngLat[], private drop: (p: LngLat) => void, private tick: (km: number) => void, private done: () => void) {
    const at = [0];
    for (let i = 1; i < path.length; i++) {
      const [x0, y0] = path[i - 1], [x1, y1] = path[i];
      at.push(at[i - 1] + Math.hypot((x1 - x0) * Math.cos(((y0 + y1) / 2) * RAD), y1 - y0) * 111.2);
    }
    this.km = at[at.length - 1];
    const n = clamp(Math.round(this.km / 0.12), 60, 24000);
    this.step = this.km / n;
    const x = new Float64Array(n + 1), y = new Float64Array(n + 1);
    for (let i = 0, j = 0; i <= n; i++) {
      const d = i * this.step;
      while (j < at.length - 2 && at[j + 1] < d) j++;
      const f = at[j + 1] > at[j] ? clamp((d - at[j]) / (at[j + 1] - at[j]), 0, 1) : 0;
      x[i] = path[j][0] + (path[j + 1][0] - path[j][0]) * f; y[i] = path[j][1] + (path[j + 1][1] - path[j][1]) * f;
    }
    // round off the survey's corners a little; the drawn line uses the same points
    const soft = Math.max(1, 0.14 / this.step);
    this.line = [smooth(x, soft), smooth(y, soft)];
    const near = clamp(this.km / 120, 0.4, 3.2) / this.step, wide = clamp(this.km / 45, 1, 11) / this.step;
    this.track = [smooth(x, near), smooth(y, near)];
    const wx = smooth(x, wide), wy = smooth(y, wide), look = Math.max(2, Math.round(wide * 0.9));
    const h = new Float64Array(n + 1);
    for (let i = 0; i <= n; i++) {
      const a = clamp(i - Math.round(look / 3), 0, n), b = clamp(i + look, 0, n);
      const raw = b > a ? Math.atan2((wx[b] - wx[a]) * Math.cos(wy[i] * RAD), wy[b] - wy[a]) / RAD : 0;
      h[i] = i ? h[i - 1] + turn(h[i - 1] % 360, raw) : raw; // unwrapped, so it can be smoothed
    }
    this.heading = smooth(h, wide * 0.6);

    // Low and slow at the places worth seeing, high and fast between them. The
    // speed always matches the height, so the ground passes at the same pace on
    // screen and the map needs about the same number of new tiles each second.
    const stops = [0, ...trip.events.filter(e => e.kind === 'join' || e.kind === 'dam' || e.big).map(e => e.km), this.km].sort((a, b) => a - b);
    const hold = Math.min(HOLD, this.km / 10);
    this.level = new Float64Array(n + 1);
    for (let i = 0, j = 0; i <= n; i++) {
      const d = i * this.step;
      while (j < stops.length - 1 && Math.abs(stops[j + 1] - d) <= Math.abs(stops[j] - d)) j++;
      // with speed tied to height, this climbs CLIMB zoom levels per second
      const up = Math.log2(1 + (Math.max(0, Math.abs(stops[j] - d) - hold) * CLIMB * Math.LN2) / SLOW);
      this.level[i] = LOW - Math.min(LOW - HIGH, up);
    }
    this.time = this.timing();
    this.level = this.calm(this.level, 0.6);
    this.time = this.timing();
    // from high up the river's bends pass quickly; do not swing the view at each one
    this.heading = this.calm(this.heading, 0.8);
    this.bearing = this.heading[0];
    this.zoom = this.level[0];
    this.seconds = this.time[n];
    this.ratio = map.getPixelRatio();

    // the map measures along the line in Web Mercator, where the north is stretched
    const north = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * RAD) / 2)) / RAD, [lx, ly] = this.line;
    this.share = new Float64Array(n + 1);
    for (let i = 1; i <= n; i++) this.share[i] = this.share[i - 1] + Math.hypot(lx[i] - lx[i - 1], north(ly[i]) - north(ly[i - 1]));
    this.share = this.share.map(v => v / this.share[n]);
    this.paint(); // all white until the drop moves
  }

  /** Seconds needed to reach each sample, from the height there. */
  private timing(): Float64Array {
    const t = new Float64Array(this.level.length);
    for (let i = 1; i < t.length; i++) {
      const d = i * this.step, edge = 0.25 + 0.75 * ease(Math.min(d, this.km - d) / Math.min(3, this.km / 4));
      t[i] = t[i - 1] + this.step / (SLOW * 2 ** (LOW - this.level[i]) * edge);
    }
    return t;
  }
  /** Smooths a value over seconds of the ride instead of kilometres, as the eye sees it. */
  private calm(v: Float64Array, seconds: number): Float64Array {
    const rate = 20, total = this.time[this.time.length - 1], m = Math.max(2, Math.ceil(total * rate));
    const even = smooth(Float64Array.from({ length: m + 1 }, (_, i) => this.sample(v, this.kmAt((total * i) / m))), seconds * rate);
    return v.map((_, i) => {
      const u = (this.time[i] / total) * m, k = Math.min(m - 1, Math.floor(u));
      return even[k] + (even[k + 1] - even[k]) * (u - k);
    });
  }

  private sample(a: Float64Array, km: number): number {
    const u = clamp(km / this.step, 0, a.length - 1), i = Math.min(a.length - 2, Math.floor(u));
    return a[i] + (a[i + 1] - a[i]) * (u - i);
  }
  /** The line to draw on the map, exactly the one the drop runs on. */
  drawn(): LngLat[] { return Array.from(this.line[0], (lng, i): LngLat => [lng, this.line[1][i]]); }
  point(km = this.position): LngLat { return [this.sample(this.line[0], km), this.sample(this.line[1], km)]; }
  private kmAt(t: number): number {
    let a = 0, b = this.time.length - 1;
    while (b - a > 1) { const m = (a + b) >> 1; if (this.time[m] <= t) a = m; else b = m; }
    const s = this.time[b] - this.time[a];
    return (a + (s ? clamp((t - this.time[a]) / s, 0, 1) : 0)) * this.step;
  }
  /** The view the opening flight should end on, so that the ride starts without a jump. */
  opening() { return { center: [this.track[0][0], this.track[1][0]] as LngLat, bearing: this.heading[0], pitch: this.flat ? 0 : PITCH, zoom: this.zoom }; }

  seek(km: number) {
    this.position = clamp(km, 0, this.km); this.clock = this.sample(this.time, this.position); this.rest = 0;
    if (performance.now() - this.painted >= REPAINT) this.paint(); else this.stale = true; // the loop paints it soon
    if (!this.frame) this.start();
  }
  play() { if (this.position >= this.km - 0.01) { this.painted = 0; this.seek(0); } this.playing = true; this.start(); }
  pause() { this.playing = false; this.paint(); }

  /** Blue up to the drop again, after something else coloured the route. */
  repaint() { this.paint(); }

  /** Turn the route blue up to the drop, or to where it will be in so many seconds. */
  private paint(ahead = 0) {
    const km = ahead ? this.kmAt(this.clock + ahead * this.rate) : this.position;
    this.painted = performance.now(); this.stale = false;
    this.map.setPaintProperty('wet', 'line-gradient', wetUntil(km >= this.km - 0.001 ? 1 : this.sample(this.share, km)), { validate: false });
  }
  follow() { this.following = true; this.ground = null; this.bearing = this.map.getBearing(); this.zoom = this.map.getZoom(); this.pitch = this.map.getPitch(); this.start(); }

  start() {
    this.rest = 0;
    if (this.frame) return;
    this.map.setCenterClampedToGround(false);
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.loop);
  }
  stop() {
    cancelAnimationFrame(this.frame); this.frame = 0; this.playing = false;
    this.map.setCenterClampedToGround(true);
    if (this.map.getPixelRatio() !== this.ratio) this.map.setPixelRatio(this.ratio);
  }

  private loop = (now: number) => {
    // once paused and settled, stop drawing: a still picture should not drain the battery
    this.rest = this.playing || (this.following && !this.settled) ? 0 : this.rest + (now - this.last);
    if (this.rest > 1500) { this.frame = 0; return; }
    this.frame = requestAnimationFrame(this.loop);
    const raw = (now - this.last) / 1000, dt = Math.min(raw, 0.05);
    this.last = now;
    if (this.playing) {
      this.wait(raw);
      // lower than planned among mountains, so slower too: the ground passes at the same pace
      const plan = this.sample(this.level, this.position);
      this.rate = this.speed * this.flow * 2 ** (plan - this.height(plan) - this.loft());
      this.clock += dt * this.rate;
      this.position = this.kmAt(this.clock);
      this.watch(raw);
    }
    if ((this.playing || this.stale) && performance.now() - this.painted >= REPAINT) this.paint(this.playing ? 0.1 : 0);
    const p = this.point();
    this.drop(p);
    this.tick(this.position);
    if (this.following) this.place(dt);
    if (this.playing && this.position >= this.km - 0.001) { this.playing = false; this.position = this.km; this.tick(this.km); this.done(); }
  };

  private place(dt: number) {
    const km = this.position, target: LngLat = [this.sample(this.track[0], km), this.sample(this.track[1], km)];
    const soft = (rate: number) => 1 - Math.exp(-dt * rate);
    const most = (step: number, perSecond: number) => clamp(step, -perSecond * dt, perSecond * dt);
    this.measure();
    // two soft steps in a row, so the view tilts over about two seconds without a jolt at either end
    this.steep += (this.relief - this.steep) * soft(2.4);
    const pitch = this.flat ? 0 : PITCH + (STEEP_PITCH - PITCH) * this.steep;
    this.pitch += (pitch - this.pitch) * soft(2.4);
    this.bearing += most(turn(this.bearing, this.sample(this.heading, km)) * soft(1.5), TURN);
    const level = this.height(this.sample(this.level, km)), gap = Math.abs(level - this.zoom);
    this.zoom += most((level - this.zoom) * soft(2.4), RISE);
    this.settled = gap < 0.02 && Math.abs(pitch - this.pitch) < 0.1 && Math.abs(this.relief - this.steep) < 0.01 && Math.abs(turn(this.bearing, this.sample(this.heading, km))) < 0.3;
    const g = this.map.queryTerrainElevation(target);
    if (g !== null) this.ground = this.ground === null ? g : this.ground + (g - this.ground) * soft(1.3);
    this.map.jumpTo({ center: target, bearing: this.bearing, pitch: this.pitch, zoom: this.zoom, elevation: this.ground ?? 0 });
    if (this.playing) this.fetchAhead(km);
  }

  /** The planned zoom, kept closer to the ground among mountains. */
  private height(level: number): number { return Math.max(level, HIGH + (STEEP_ZOOM - HIGH) * this.steep) - this.loft(); }
  /** Zoom levels to stay higher up at great speed, so that the ground, and the tiles to load, pass no faster than at LOFT. */
  private loft(): number { return Math.max(0, Math.log2(this.speed / LOFT)); }

  /** Four times a second, see how mountainous the ground around the drop is. */
  private measure() {
    if (this.last - this.measured < 250) return;
    this.measured = this.last;
    const [lng, lat] = this.point();
    let low = Infinity, high = -Infinity, seen = 0;
    for (let ring = 0; ring <= 3; ring++) for (let i = 0; i < (ring ? ring * 8 : 1); i++) {
      const a = (i / (ring * 8 || 1)) * 2 * Math.PI, d = ((ring / 3) * NEARBY) / 111.2;
      const h = this.map.queryTerrainElevation([lng + (Math.sin(a) * d) / Math.cos(lat * RAD), lat + Math.cos(a) * d]);
      if (!h) continue; // the map gives 0 where the terrain has not loaded
      const land = Math.max(0, h); // the terrain also has the sea floor
      seen++; low = Math.min(low, land); high = Math.max(high, land);
    }
    if (seen >= 25) this.relief = ease(((high - low) / EXAGGERATION - FLAT) / (STEEP - FLAT));
  }

  /** Ask for the ground ahead early, so that it is in the browser cache when the camera gets there. */
  private fetchAhead(km: number) {
    const pace = this.kmAt(this.clock + 9 * this.speed) - km;
    for (let s = 1; s <= 5 && this.pending < 8; s++) {
      const ahead = km + (pace * s) / 5, [lng, lat] = this.point(ahead), z = this.height(this.sample(this.level, ahead));
      for (const [url, zz] of [[SATELLITE, Math.round(z) + 1], [TERRAIN, Math.min(12, Math.floor(z))]] as const) {
        if (url === SATELLITE && !this.photo) continue;
        const n = 2 ** zz, x = Math.floor(((lng + 180) / 360) * n), y = Math.floor(((1 - Math.log(Math.tan(lat * RAD) + 1 / Math.cos(lat * RAD)) / Math.PI) / 2) * n);
        const u = url.replace('{z}', `${zz}`).replace('{x}', `${x}`).replace('{y}', `${y}`);
        if (this.asked.has(u)) continue;
        this.asked.add(u); this.pending++;
        fetch(u, { priority: 'low' } as RequestInit).then(r => r.blob()).catch(() => {}).finally(() => { this.pending--; });
      }
    }
  }

  /** Ease off while the map is still loading, and pick up again once it is there. */
  private wait(dt: number) {
    this.missing = this.map.areTilesLoaded() ? 0 : this.missing + dt;
    // while the camera moves, some tile at the edge is nearly always missing; only a long wait counts
    const late = this.missing > PATIENCE;
    this.flow += ((late ? SLOWEST : 1) - this.flow) * (1 - Math.exp(-dt * (late ? 0.8 : 1.2)));
  }

  /** On a slow device, draw fewer pixels, but only when it stays below 24 frames a second. */
  private watch(raw: number) {
    if (document.hidden || raw > 0.4) return;
    this.frameTime += (raw - this.frameTime) * 0.1;
    this.slow = this.frameTime > 1 / 24 ? this.slow + raw : 0;
    const r = this.map.getPixelRatio();
    if (this.slow > 3 && r > 1) { this.map.setPixelRatio(Math.max(1, r * 0.8)); this.slow = 0; }
  }
}
