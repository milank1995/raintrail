'use client';

import { useEffect, useRef, useState } from 'react';
import type { Look } from '@/lib/keep';
import { Icon } from './Icon';

const SHOW: [key: 'towns' | 'rivers' | 'states', label: string][] = [['towns', 'Town names'], ['rivers', 'Other rivers'], ['states', 'State borders']];

/** The buttons on the right edge of the map. */
export default function MapTools({ look, onLook, flat, onFlat, finding, onFind }: { look: Look; onLook: (l: Look) => void; flat: boolean; onFlat: () => void; finding: boolean; onFind: () => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => {
      if (box.current?.contains(e.target as Node)) return;
      setOpen(false);
      if (!(e.target as Element).closest('.map')) return;
      // this tap only closes the panel: keep its click from the map, where it would let a raindrop fall
      const stop = (c: MouseEvent) => c.stopPropagation();
      addEventListener('click', stop, { capture: true, once: true });
      addEventListener('pointerdown', () => removeEventListener('click', stop, true), { capture: true, once: true }); // a drag may end without a click
    };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    addEventListener('pointerdown', away); addEventListener('keydown', key);
    return () => { removeEventListener('pointerdown', away); removeEventListener('keydown', key); };
  }, [open]);

  return (
    <div className="tools" ref={box}>
      <button className="round" onClick={onFind} disabled={finding} aria-label="Let a raindrop fall where I am" title="Start where I am" data-busy={finding || undefined}><Icon name="locate" /></button>
      <button className="round" onClick={() => setOpen(v => !v)} aria-expanded={open} aria-label="Map layers" title="Map layers"><Icon name="layers" /></button>
      <button className="round text" onClick={onFlat} aria-label={flat ? 'Show the map in 3D' : 'Show the map from above'} title={flat ? 'Show in 3D' : 'Show from above'}>{flat ? '3D' : '2D'}</button>
      {open && (
        <div className="layers" role="group" aria-label="Map layers">
          <div className="grounds">
            {([['satellite', 'Satellite'], ['relief', 'Relief']] as const).map(([k, label]) => (
              <button key={k} className={k} aria-pressed={look.ground === k} onClick={() => onLook({ ...look, ground: k })}><i aria-hidden="true" />{label}</button>
            ))}
          </div>
          {SHOW.map(([k, label]) => <label key={k}>{label}<input type="checkbox" role="switch" checked={look[k]} onChange={e => onLook({ ...look, [k]: e.target.checked })} /></label>)}
        </div>
      )}
    </div>
  );
}
