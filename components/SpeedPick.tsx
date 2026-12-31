'use client';

import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { SPEEDS } from '@/lib/keep';
import { Icon } from './Icon';
import { useAway } from './useAway';

const NOTE: Record<number, string> = { 0.5: 'Slow', 1: 'Normal', 8: 'Long rivers' };

/** The speed of the ride: a button that shows it, and a short list to pick from. */
export default function SpeedPick({ speed, onSpeed }: { speed: number; onSpeed: (v: number) => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null);
  useAway(box, open, useCallback(() => setOpen(false), []));
  useEffect(() => { if (open) box.current?.querySelector<HTMLElement>('[aria-checked="true"]')?.focus(); }, [open]);
  const pick = (v: number) => { onSpeed(v); setOpen(false); button.current?.focus(); };
  const keys = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (!step) { if (e.key === 'Escape') button.current?.focus(); return; }
    e.preventDefault();
    const all = [...box.current!.querySelectorAll<HTMLElement>('[role="menuitemradio"]')];
    all[(all.indexOf(document.activeElement as HTMLElement) + step + all.length) % all.length]?.focus();
  };
  return (
    <div className="speed" ref={box}>
      <button ref={button} className="pace" onClick={() => setOpen(v => !v)} aria-haspopup="menu" aria-expanded={open} aria-label={`Speed: ${speed}x. Change it`} title="Speed">{speed}x</button>
      {open && (
        <div className="speeds" role="menu" aria-label="Speed" onKeyDown={keys}>
          {[...SPEEDS].reverse().map(v => (
            <button key={v} role="menuitemradio" aria-checked={v === speed} onClick={() => pick(v)}><b>{v}x</b><span>{NOTE[v]}</span>{v === speed && <Icon name="tick" />}</button>
          ))}
        </div>
      )}
    </div>
  );
}
