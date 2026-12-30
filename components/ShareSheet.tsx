'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import { LngLatBounds, type Map as MapLibre } from 'maplibre-gl';
import { decode } from '@/lib/polyline';
import { town } from '@/lib/names';
import type { Trip } from '@/lib/types';
import Sheet from './Sheet';
import { Icon } from './Icon';

/** Reads the map picture in the same frame it is drawn, so the map needs no slow preserveDrawingBuffer. */
function snapshot(map: MapLibre, trip: Trip): Promise<{ image: HTMLCanvasElement; from: [number, number]; to: [number, number] }> {
  const path = decode(trip.path), b = new LngLatBounds(path[0], path[0]);
  path.forEach(p => b.extend(p));
  map.setCenterClampedToGround(true);
  // the card keeps a 1080 x 820 cut from the middle, so the route has to fit inside that
  const { clientWidth: cw, clientHeight: ch } = map.getCanvas(), side = Math.max(0, (cw - ch * (1080 / 820)) / 2), end = Math.max(0, (ch - cw * (820 / 1080)) / 2);
  const gap = Math.min(cw, ch) * 0.11;
  map.fitBounds(b, { padding: { top: end + gap, bottom: end + gap, left: side + gap, right: side + gap }, pitch: 0, bearing: 0, duration: 0, maxZoom: 12 });
  return new Promise(done => {
    let over = false;
    const take = () => {
      if (over) return; over = true;
      map.once('render', () => {
        const c = map.getCanvas(), image = document.createElement('canvas');
        image.width = c.width; image.height = c.height; image.getContext('2d')!.drawImage(c, 0, 0);
        const k = c.width / c.clientWidth, a = map.project(path[0]), z = map.project(path[path.length - 1]);
        done({ image, from: [a.x * k, a.y * k], to: [z.x * k, z.y * k] });
      });
      map.triggerRepaint();
    };
    map.once('idle', take); setTimeout(take, 5000);
  });
}

export default function ShareSheet({ trip, map, onClose }: { trip: Trip; map: RefObject<MapLibre | null>; onClose: () => void }) {
  const [name, setName] = useState(town(trip.name));
  const [shot, setShot] = useState<Awaited<ReturnType<typeof snapshot>> | null>(null);
  const [src, setSrc] = useState('');
  const [note, setNote] = useState('');
  const card = useRef<HTMLCanvasElement | null>(null);
  const title = name.trim() ? `A raindrop from ${name.trim()}` : 'My raindrop';
  const text = `${name.trim() ? `Where does the rain in ${name.trim()} go?` : 'Where does my raindrop go?'} ${trip.rivers.map(r => r.name).join(' → ')} → ${trip.end}. ${Math.round(trip.km).toLocaleString('en-IN')} km in all!`;

  useEffect(() => { let on = true; if (map.current) void snapshot(map.current, trip).then(s => { if (on) setShot(s); }); return () => { on = false; }; }, [map, trip]);
  useEffect(() => {
    if (!shot) return;
    let on = true;
    void Promise.all(['700 90px "Anek Latin"', '600 34px "Anek Latin"', '400 34px "Anek Latin"'].map(f => document.fonts.load(f))).then(() => {
      if (!on) return;
      const c = document.createElement('canvas'), g = c.getContext('2d')!, W = 1080, H = 1350, M = 820;
      c.width = W; c.height = H; card.current = c;
      g.fillStyle = '#062b38'; g.fillRect(0, 0, W, H);
      const { image, from, to } = shot, cx = (from[0] + to[0]) / 2, cy = (from[1] + to[1]) / 2;
      const need = Math.max(Math.abs(from[0] - to[0]) + 260, (Math.abs(from[1] - to[1]) + 260) * (W / M));
      const w = Math.min(image.width, Math.max(need, Math.min(image.width, image.height * (W / M)))), h = Math.min(image.height, w * (M / W)), ww = h * (W / M);
      const sx = Math.max(0, Math.min(image.width - ww, cx - ww / 2)), sy = Math.max(0, Math.min(image.height - h, cy - h / 2)), k = W / ww;
      g.imageSmoothingQuality = 'high'; g.drawImage(image, sx, sy, ww, h, 0, 0, W, M);
      const dot = (p: [number, number], fill: string) => { g.beginPath(); g.arc((p[0] - sx) * k, (p[1] - sy) * k, 17, 0, 7); g.fillStyle = fill; g.fill(); g.lineWidth = 6; g.strokeStyle = '#fff'; g.stroke(); };
      g.save(); g.beginPath(); g.rect(0, 0, W, M); g.clip(); dot(to, '#38b6d8'); dot(from, '#ffb84d'); g.restore();
      const fit = (s: string, font: (z: number) => string, z: number) => { do { g.font = font(z); z -= 2; } while (g.measureText(s).width > 960 && z > 28); };
      g.fillStyle = '#fff'; fit(title, z => `700 ${z}px "Anek Latin"`, 84); g.fillText(title, 60, 922);
      const r = trip.rivers.map(q => q.name), list = r.length > 6 ? [...r.slice(0, 3), '…', ...r.slice(-2)] : r;
      g.font = '400 38px "Anek Latin"'; g.fillStyle = '#b5d5dd';
      let line = '', y = 990;
      [...list, trip.end].forEach((s, i, a) => { const t = s + (i < a.length - 1 ? '  →  ' : ''); if (g.measureText(line + t).width > 960) { g.fillText(line, 60, y); y += 50; line = ''; } line += t; });
      g.fillText(line, 60, y);
      g.fillStyle = '#38b6d8'; g.font = '700 124px "Anek Latin"'; g.fillText(`${Math.round(trip.km).toLocaleString('en-IN')} km`, 56, 1250);
      // the name and mark, at the lower right
      g.textAlign = 'right'; g.fillStyle = '#fff'; g.font = '700 46px "Anek Latin"'; g.fillText('RainTrail', 1020, 1214);
      const wide = g.measureText('RainTrail').width;
      g.fillStyle = '#b5d5dd'; g.font = '400 30px "Anek Latin"'; g.fillText(location.host.startsWith('localhost') ? 'Where does a raindrop go?' : location.host, 1020, 1254); g.textAlign = 'left';
      g.save(); g.translate(1020 - wide - 50, 1172); g.scale(0.9, 0.9); g.fillStyle = '#fff'; g.fill(new Path2D('M20 2C20 2 4 24 4 35a16 16 0 0 0 32 0C36 24 20 2 20 2Z')); g.restore();
      setSrc(c.toDataURL('image/jpeg', 0.92));
    });
    return () => { on = false; };
  }, [shot, title, trip]);

  const send = () => card.current?.toBlob(async blob => {
    if (!blob) return;
    const file = new File([blob], 'raintrail.jpg', { type: 'image/jpeg' });
    if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], text, url: location.href }); } catch { /* closed by the user */ } return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    setNote('Image downloaded.');
  }, 'image/jpeg', 0.92);
  const copy = async () => { try { await navigator.clipboard.writeText(`${text} ${location.href}`); setNote('Link and text copied.'); } catch { setNote("Could not copy. Check your browser's permissions."); } };

  return (
    <Sheet title="Share this journey" onClose={onClose} wide>
      <div className="share">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {src ? <img src={src} alt={`Share card: ${title}`} /> : <div className="making" role="status">Making your card</div>}
        <div className="say">
          <p>A picture of the whole route, ready for WhatsApp or Instagram.</p>
          <label>Name on the card<input value={name} maxLength={28} placeholder="Your town or village" onChange={e => setName(e.target.value)} /></label>
          <div className="row"><button className="solid" onClick={send} disabled={!src}><Icon name="share" />Share picture</button><button className="quiet" onClick={copy}><Icon name="link" />Copy link</button></div>
          <p className="fine" role="status">{note}</p>
        </div>
      </div>
    </Sheet>
  );
}
