import { LngLatBounds, type Map as MapLibre } from 'maplibre-gl';
import { decode } from './polyline';
import type { Trip } from './types';

export type Size = 'post' | 'story' | 'square';
/** Everything in card pixels. `map` is the height of the map part; `room` keeps the route clear of an app's own buttons at the top. */
export const SIZES: Record<Size, { label: string; use: string; h: number; map: number; room: number; title: number; list: number; km: number; credit: number; lines: number }> = {
  post: { label: 'Post', use: '4:5', h: 1350, map: 820, room: 0, title: 922, list: 988, km: 1230, credit: 1312, lines: 3 },
  story: { label: 'Story', use: '9:16', h: 1920, map: 1240, room: 150, title: 1330, list: 1398, km: 1660, credit: 1870, lines: 3 },
  square: { label: 'Square', use: '1:1', h: 1080, map: 600, room: 0, title: 694, list: 756, km: 962, credit: 1042, lines: 2 },
};
const W = 1080, CSS = 900; // the map is drawn 900 CSS px wide, so that its place names are easy to read on the card

export interface Shot { image: HTMLCanvasElement; from: [number, number]; to: [number, number] }

/**
 * Borrows the map on screen to draw the card. It is given the shape of the card while a still
 * picture stands in for it, so every phone and laptop makes the same sharp card. `close`
 * puts the map back as it was.
 */
export class Studio {
  private still: HTMLCanvasElement | null = null;
  private before: { ratio: number; view: Parameters<MapLibre['jumpTo']>[0] } | null = null;
  private job = 0;
  constructor(private map: MapLibre) {}

  private frame<T>(read: (canvas: HTMLCanvasElement) => T): Promise<T> {
    // read in the same frame it is drawn, so the map needs no slow preserveDrawingBuffer
    return new Promise(done => { this.map.once('render', () => done(read(this.map.getCanvas()))); this.map.triggerRepaint(); });
  }

  async shoot(trip: Trip, size: Size): Promise<Shot | null> {
    const id = ++this.job, m = this.map, box = m.getContainer(), s = SIZES[size];
    if (!this.before) {
      const still = this.still = document.createElement('canvas'), before = { ratio: m.getPixelRatio(), view: { center: m.getCenter(), zoom: m.getZoom(), pitch: m.getPitch(), bearing: m.getBearing() } };
      still.className = 'still';
      await this.frame(c => { still.width = c.width; still.height = c.height; still.getContext('2d')!.drawImage(c, 0, 0); });
      if (id !== this.job) return null;
      this.before = before;
      box.after(still);
    }
    const css = Math.round((CSS * s.map) / W);
    box.style.inset = '0 auto auto 0'; box.style.width = `${CSS}px`; box.style.height = `${css}px`;
    m.setPixelRatio(W / CSS); m.resize();
    const path = decode(trip.path), b = new LngLatBounds(path[0], path[0]);
    path.forEach(p => b.extend(p));
    m.setCenterClampedToGround(true);
    const gap = Math.min(CSS, css) * 0.12, fade = size === 'story' ? 110 : 0;
    m.fitBounds(b, { padding: { top: gap + (s.room * CSS) / W, bottom: gap + fade, left: gap, right: gap }, pitch: 0, bearing: 0, duration: 0, maxZoom: 12 });
    await new Promise<void>(ok => { const t = setTimeout(ok, 7000); m.once('idle', () => { clearTimeout(t); ok(); }); });
    if (id !== this.job) return null;
    return this.frame(c => {
      const image = document.createElement('canvas'), k = c.width / CSS, a = m.project(path[0]), z = m.project(path[path.length - 1]);
      image.width = c.width; image.height = c.height; image.getContext('2d')!.drawImage(c, 0, 0);
      return { image, from: [a.x * k, a.y * k], to: [z.x * k, z.y * k] };
    });
  }

  close() {
    this.job++;
    const m = this.map, box = m.getContainer(), { still, before } = this;
    this.still = null; this.before = null;
    if (!before) { still?.remove(); return; }
    box.style.inset = box.style.width = box.style.height = '';
    m.setPixelRatio(before.ratio); m.resize(); m.jumpTo(before.view);
    // the still picture goes once the map behind it is ready
    const t = setTimeout(() => still?.remove(), 1500);
    m.once('idle', () => { clearTimeout(t); still?.remove(); });
  }
}

const SOFT = '#b5d5dd', PANEL = '#062b38', WATER = '#38b6d8';
const face = (weight: number, px: number) => `${weight} ${px}px "Anek Latin"`;

export async function drawCard(shot: Shot, trip: Trip, title: string, size: Size, photo: boolean): Promise<HTMLCanvasElement> {
  await Promise.all([700, 600, 400].map(w => document.fonts.load(face(w, 40))));
  const s = SIZES[size], c = document.createElement('canvas'), g = c.getContext('2d')!;
  c.width = W; c.height = s.h;
  g.fillStyle = PANEL; g.fillRect(0, 0, W, s.h);
  g.imageSmoothingQuality = 'high'; g.drawImage(shot.image, 0, 0, W, s.map);
  const k = W / shot.image.width;
  const dot = (p: [number, number], fill: string) => { g.beginPath(); g.arc(p[0] * k, p[1] * k, 17, 0, 7); g.fillStyle = fill; g.fill(); g.lineWidth = 6; g.strokeStyle = '#fff'; g.stroke(); };
  dot(shot.to, WATER); dot(shot.from, '#ffb84d');
  if (size === 'story') { const f = g.createLinearGradient(0, s.map - 170, 0, s.map); f.addColorStop(0, '#062b3800'); f.addColorStop(1, PANEL); g.fillStyle = f; g.fillRect(0, s.map - 170, W, 171); }

  const wide = W - 120;
  let z = size === 'square' ? 76 : 84;
  do { g.font = face(700, z); z -= 2; } while (g.measureText(title).width > wide && z > 28);
  g.fillStyle = '#fff'; g.fillText(title, 60, s.title);

  // the rivers, with some left out in the middle when they do not fit
  g.font = face(400, 38); g.fillStyle = SOFT;
  const wrap = (names: string[]) => {
    const lines: string[] = [''];
    names.forEach((n, i) => { const t = n + (i < names.length - 1 ? '  →  ' : ''); if (lines[lines.length - 1] && g.measureText(lines[lines.length - 1] + t.trimEnd()).width > wide) lines.push(''); lines[lines.length - 1] += t; });
    return lines;
  };
  const rivers = trip.rivers.map(r => r.name);
  let lines = wrap([...rivers, trip.end]);
  for (let keep = rivers.length - 1; lines.length > s.lines && keep >= 2; keep--) lines = wrap([...rivers.slice(0, Math.ceil(keep / 2)), '…', ...rivers.slice(rivers.length - Math.floor(keep / 2)), trip.end]);
  lines.slice(0, s.lines).forEach((l, i) => g.fillText(l, 60, s.list + i * 50));

  g.fillStyle = WATER; g.font = face(700, size === 'square' ? 108 : 124); g.fillText(`${Math.round(trip.km).toLocaleString('en-IN')} km`, 56, s.km);
  g.textAlign = 'right'; g.fillStyle = '#fff'; g.font = face(700, 46); g.fillText('RainTrail', W - 60, s.km - 40);
  const mark = g.measureText('RainTrail').width;
  g.fillStyle = SOFT; g.font = face(400, 30); g.fillText(/^(localhost|127\.)/.test(location.host) ? 'Where does a raindrop go?' : location.host, W - 60, s.km); g.textAlign = 'left';
  g.save(); g.translate(W - 60 - mark - 50, s.km - 82); g.scale(0.9, 0.9); g.fillStyle = '#fff'; g.fill(new Path2D('M20 2C20 2 4 24 4 35a16 16 0 0 0 32 0C36 24 20 2 20 2Z')); g.restore();

  // the licences ask for these names wherever the picture goes
  g.fillStyle = '#8fb4be'; g.font = face(400, 21);
  g.fillText(`${photo ? 'Satellite: Sentinel-2 cloudless by EOX (modified Copernicus Sentinel data 2016), CC BY 4.0' : 'Terrain: Mapzen'}  |  Rivers: India-WRIS`, 60, s.credit, wide);
  return c;
}
