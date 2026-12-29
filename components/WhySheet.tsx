'use client';

import { the } from '@/lib/names';
import type { Trip } from '@/lib/types';
import Sheet from './Sheet';

const metres = (m: number) => `~${(Math.round(m / 50) * 50).toLocaleString('en-IN')} m`;

/** A cut through the land: the coast the drop did not reach, the drop, and its real way down. */
export default function WhySheet({ trip, onClose }: { trip: Trip; onClose: () => void }) {
  const w = trip.why!, n = w.section.length - 1, here = w.section[n], top = w.section[w.ridge], ridge = w.ridge < n - 5 && top > here + 40;
  const max = Math.max(top, here, 200) * 1.2, W = 640, base = 250;
  const y = (m: number) => base - (m / max) * 190, x1 = (i: number) => 50 + (i / n) * 235, x2 = (i: number) => 285 + (i / 240) * 305;
  const river = trip.profile.map((m, i) => `${x2(i).toFixed(1)} ${y(Math.min(m, here)).toFixed(1)}`).join('L');
  const land = w.section.map((m, i) => `${x1(i).toFixed(1)} ${y(m).toFixed(1)}`).join('L');
  const last = trip.rivers[trip.rivers.length - 1].name;
  return (
    <Sheet title={`The ${w.sea} was closer. Why didn't it go there?`} onClose={onClose}>
      <svg className="cut" viewBox={`0 0 ${W} 300`} role="img" aria-label="Cross-section of the land and its height">
        <rect width={W} height="272" rx="14" className="air" />
        <path d={`M0 ${base}H${W}V272H0Z`} className="sea" />
        <path d={`M${land}L${river}L590 272L50 272Z`} className="soil" />
        <path d={`M${river}`} className="flow" />
        {ridge && <><path d={`M${x1(n) - 10} ${y(here) - 16}L${x1(w.ridge) + 12} ${y(top) - 12}`} className="no" /><path d={`M${x1(w.ridge) - 9} ${y(top) - 25}l18 18m0-18l-18 18`} className="cross" />
          <text x={Math.max(14, x1(w.ridge) - 46)} y={y(top) - 36}>{w.sahyadri ? 'Western Ghats (Sahyadri)' : 'High ground'} {metres(top)}</text></>}
        <circle cx={x1(n)} cy={y(here) - 9} r="9" className="here" />
        <text x={x1(n) + 18} y={y(here) - 14}>{trip.name} {metres(here)}</text>
        <text x="8" y="295">{w.sea}</text><text x={W - 8} y="295" textAnchor="end">{trip.end}</text>
      </svg>
      <p>{ridge
        ? `The ${w.sea} is ${w.nearKm} km away in a straight line, but ${w.sahyadri ? 'the Western Ghats (Sahyadri) stand' : 'higher ground stands'} in between. Water cannot flow uphill, so the drop runs down the other side and reaches ${the(trip.end)} by way of ${the(last)}.`
        : `The ${w.sea} is ${w.nearKm} km away in a straight line, but water follows the slope, not the shortest path. The land here tilts towards ${the(trip.rivers[0].name)}, which leads to ${the(trip.end)}.`}</p>
      <p className="fine">Heights are approximate and come from coarse data.</p>
    </Sheet>
  );
}
