/** The satellite tiles kept on our own site: these zoom levels, for this box (west, south, east, north). */
export const GROUND = { from: 3, to: 6, box: /** @type {[number, number, number, number]} */ ([45, -8, 118, 48]) };

/** Where to load a satellite tile from. */
export function ground(/** @type {string} */ url, /** @type {string} */ origin) {
  const m = /tiles\.maps\.eox\.at\/.*\/g\/(\d+)\/(\d+)\/(\d+)\.jpg$/.exec(url);
  if (!m) return url;
  const [z, y, x] = m.slice(1).map(Number), n = 2 ** z, [w, s, e, no] = GROUND.box;
  if (z < GROUND.from || z > GROUND.to) return url;
  const row = (/** @type {number} */ lat) => Math.floor(((1 - Math.log(Math.tan((lat * Math.PI) / 180) + 1 / Math.cos((lat * Math.PI) / 180)) / Math.PI) / 2) * n);
  return x >= Math.floor(((w + 180) / 360) * n) && x <= Math.floor(((e + 180) / 360) * n) && y >= row(no) && y <= row(s) ? `${origin}/ground/${z}/${y}/${x}.jpg` : url;
}
