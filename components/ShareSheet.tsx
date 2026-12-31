'use client';

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { Map as MapLibre } from 'maplibre-gl';
import { town } from '@/lib/names';
import { drawCard, SIZES, Studio, type Shot, type Size } from '@/lib/shareCard';
import type { Trip } from '@/lib/types';
import Sheet from './Sheet';
import { Icon } from './Icon';

const TYPE = 'image/jpeg';
const canSend = () => { try { return !!navigator.canShare?.({ files: [new File([''], 'a.jpg', { type: TYPE })] }); } catch { return false; } };
const canPaste = () => typeof ClipboardItem !== 'undefined' && !!navigator.clipboard?.write && matchMedia('(pointer: fine)').matches;

export default function ShareSheet({ trip, map, photo, onClose }: { trip: Trip; map: RefObject<MapLibre | null>; photo: boolean; onClose: () => void }) {
  const [size, setSize] = useState<Size>('post');
  const [name, setName] = useState(town(trip.name));
  const [card, setCard] = useState<{ canvas: HTMLCanvasElement; src: string; size: Size } | null>(null);
  const [note, setNote] = useState('');
  const [send] = useState(canSend);
  const [paste] = useState(canPaste);
  const studio = useRef<Studio | null>(null);
  const shots = useRef<Partial<Record<Size, Shot>>>({});
  const who = name.trim(), title = who ? `A raindrop from ${who}` : 'My raindrop';
  const text = `${who ? `Where does the rain in ${who} go?` : 'Where does my raindrop go?'} ${trip.rivers.map(r => r.name).join(' → ')} → ${trip.end}. ${Math.round(trip.km).toLocaleString('en-IN')} km in all!`;
  const ready = card?.size === size;

  useEffect(() => {
    if (map.current) studio.current = new Studio(map.current);
    return () => { studio.current?.close(); studio.current = null; };
  }, [map]);
  useEffect(() => {
    let on = true;
    void (async () => {
      const shot = shots.current[size] ?? await studio.current?.shoot(trip, size);
      if (!on || !shot) return;
      shots.current[size] = shot;
      const canvas = await drawCard(shot, trip, title, size, photo);
      if (on) setCard({ canvas, src: canvas.toDataURL(TYPE, 0.9), size });
    })();
    return () => { on = false; };
  }, [size, title, trip, photo]);
  useEffect(() => { if (!note) return; const t = setTimeout(() => setNote(''), 4000); return () => clearTimeout(t); }, [note]);

  // the map goes back to its place before the ride takes the camera again
  const close = useCallback(() => { studio.current?.close(); studio.current = null; onClose(); }, [onClose]);

  const file = () => new Promise<File | null>(ok => { if (!card) ok(null); else card.canvas.toBlob(b => ok(b && new File([b], `raintrail-${who.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'journey'}-${size}.jpg`, { type: TYPE })), TYPE, 0.92); });
  const share = async () => {
    const f = await file();
    if (f) try { await navigator.share({ files: [f], text: `${text} ${location.href}` }); } catch (e) { if ((e as Error).name !== 'AbortError') setNote('Could not open sharing. Download the picture instead.'); }
  };
  const download = async () => {
    const f = await file();
    if (!f) return;
    const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    setNote('Picture downloaded.');
  };
  const copyPicture = async () => {
    try {
      // browsers only take PNG on the clipboard
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': new Promise<Blob>((ok, no) => card!.canvas.toBlob(b => b ? ok(b) : no(new Error()), 'image/png')) })]);
      setNote('Picture copied. Paste it in any chat.');
    } catch { setNote('Could not copy the picture. Download it instead.'); }
  };
  const copyLink = async () => { try { await navigator.clipboard.writeText(`${text} ${location.href}`); setNote('Link copied.'); } catch { setNote("Could not copy. Check your browser's permissions."); } };

  return (
    <Sheet title="Share this journey" onClose={close} wide>
      <div className="share">
        <div className="proof" data-size={card?.size ?? size} data-busy={!ready || undefined}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {card && <img src={card.src} alt={`Share picture: ${title}`} />}
          {!ready && <span role="status">Making your picture</span>}
        </div>
        <div className="say">
          <fieldset className="sizes">
            <legend>Size</legend>
            {(Object.keys(SIZES) as Size[]).map(k => (
              <label key={k}><input type="radio" name="size" checked={size === k} onChange={() => setSize(k)} /><i data-size={k} aria-hidden="true" /><span><b>{SIZES[k].label}</b> {SIZES[k].use}</span></label>
            ))}
          </fieldset>
          <label className="who">Name on the picture<input value={name} maxLength={28} placeholder="Your town or village" onChange={e => setName(e.target.value)} /></label>
          <div className="ways">
            {send ? <button className="solid" onClick={share} disabled={!ready}><Icon name="share" />Share picture</button>
              : <button className="solid" onClick={download} disabled={!ready}><Icon name="down" />Download picture</button>}
            <div className="more">
              <a href={`https://wa.me/?text=${encodeURIComponent(`${text} ${typeof location === 'undefined' ? '' : location.href}`)}`} target="_blank" rel="noopener noreferrer"><Icon name="chat" />WhatsApp link</a>
              {send && <button onClick={download} disabled={!ready}><Icon name="down" />Download</button>}
              {paste && <button onClick={copyPicture} disabled={!ready}><Icon name="copy" />Copy picture</button>}
              <button onClick={copyLink}><Icon name="link" />Copy link</button>
            </div>
            <p className="fine" role="status">{note}</p>
          </div>
        </div>
      </div>
    </Sheet>
  );
}
