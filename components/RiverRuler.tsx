'use client';

import { useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react';
import { from } from '@/lib/names';
import type { Trip } from '@/lib/types';

export interface RulerHandle { move: (km: number) => void }
const H = 80, TOP = 16, FLOOR = 58;

/**
 * The timeline is the river itself: its fall from source to sea. The playhead
 * is moved straight on the DOM each frame, so React does not render for it.
 */
export default function RiverRuler({ ref, trip, onSeek, disabled }: { ref: Ref<RulerHandle>; trip: Trip; onSeek: (km: number) => void; disabled: boolean }) {
  const box = useRef<HTMLDivElement>(null), past = useRef<SVGRectElement>(null), head = useRef<SVGGElement>(null), input = useRef<HTMLInputElement>(null);
  const [w, setW] = useState(600);
  const clip = `past${trip.km.toFixed(3).replace('.', '')}`;
  const high = Math.max(60, trip.profile[0]);
  // the square root keeps the long flat plains from looking like nothing
  const y = (m: number) => FLOOR - Math.sqrt(Math.max(0, m) / high) * (FLOOR - TOP);

  useEffect(() => {
    const ro = new ResizeObserver(e => setW(Math.max(120, e[0].contentRect.width)));
    ro.observe(box.current!);
    return () => ro.disconnect();
  }, []);

  const move = (km: number) => {
    const f = Math.min(1, Math.max(0, km / trip.km)), i = f * 240, a = Math.floor(i), b = Math.min(240, a + 1);
    const h = trip.profile[a] + (trip.profile[b] - trip.profile[a]) * (i - a);
    past.current?.setAttribute('width', String(f * w));
    head.current?.setAttribute('transform', `translate(${f * w} ${y(h)})`);
    if (input.current && document.activeElement !== input.current) input.current.value = String(km);
  };
  const lastKm = useRef(0);
  useImperativeHandle(ref, () => ({ move: km => { lastKm.current = km; move(km); } }));
  useEffect(() => { lastKm.current = 0; }, [trip]);
  useEffect(() => { move(lastKm.current); });

  const { line, area } = useMemo(() => {
    const line = trip.profile.map((m, i) => `${((i / 240) * w).toFixed(1)} ${y(m).toFixed(1)}`).join('L');
    return { line: `M${line}`, area: `M${line}L${w} ${FLOOR + 1}L0 ${FLOOR + 1}Z` };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trip, w]);
  const x = (km: number) => (km / trip.km) * w;
  const names = trip.rivers.filter(r => x(r.to) - x(r.from) > r.name.length * 8 + 14);

  return (
    <div className="ruler" ref={box}>
      <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} aria-hidden="true">
        <defs><clipPath id={clip}><rect ref={past} x="0" y="0" width="0" height={H} /></clipPath></defs>
        <path d={area} className="land" />
        <path d={area} className="water" clipPath={`url(#${clip})`} />
        <path d={line} className="fall" />
        {trip.events.filter(e => e.kind === 'town' || e.kind === 'dam').map(e => <path key={`${e.name}${e.km}`} className={e.kind} d={`M${x(e.km)} ${FLOOR + 1}v${e.kind === 'dam' ? -9 : -5}`} />)}
        {trip.rivers.slice(1).map(r => <path key={r.name + r.from} className="join" d={`M${x(r.from)} ${FLOOR + 1}V${TOP - 8}`} />)}
        {names.map(r => <text key={r.name + r.from} x={(x(r.from) + x(r.to)) / 2} y={H - 3} textAnchor="middle">{r.name}</text>)}
        <g ref={head} className="head"><circle r="15" className="halo" /><circle r="7.5" /></g>
      </svg>
      <input ref={input} type="range" min={0} max={trip.km} step={trip.km / 1000} defaultValue={0} disabled={disabled} aria-label="Your place on the journey" aria-valuetext={`Kilometres from ${from(trip.name)}`}
        onChange={e => onSeek(Number(e.target.value))} onPointerUp={e => e.currentTarget.blur()} />
    </div>
  );
}
