import type { LngLat } from './types';

/** Small things kept in this browser only. Storage can be missing or full, so nothing depends on it. */
function read<T>(key: string, other: T): T { try { const v = localStorage.getItem(`raintrail.${key}`); return v ? JSON.parse(v) as T : other; } catch { return other; } }
function write(key: string, v: unknown) { try { localStorage.setItem(`raintrail.${key}`, JSON.stringify(v)); } catch { /* private window, or full */ } }

export interface Journey { name: string; at: LngLat; end: string; km: number; saved?: boolean }
const LAST = 10; // how many to remember besides the saved ones
const same = (a: Journey, b: Journey) => a.name === b.name && Math.abs(a.at[0] - b.at[0]) < 0.01 && Math.abs(a.at[1] - b.at[1]) < 0.01;

export const journeys = () => read<Journey[]>('journeys', []);
export function addJourney(j: Journey) {
  const old = journeys(), saved = old.some(o => o.saved && same(o, j));
  let n = 0;
  write('journeys', [{ ...j, saved }, ...old.filter(o => !same(o, j))].filter(o => o.saved || ++n <= LAST));
}
export function starJourney(j: Journey) { const v = journeys().map(o => same(o, j) ? { ...o, saved: !o.saved } : o); write('journeys', v); return v; }
export function forgetJourneys() { const v = journeys().filter(o => o.saved); write('journeys', v); return v; }

export interface Look { ground: 'satellite' | 'relief'; towns: boolean; rivers: boolean; states: boolean }
export const LOOK: Look = { ground: 'satellite', towns: true, rivers: true, states: true };
export const look = (): Look => ({ ...LOOK, ...read<Partial<Look>>('look', {}) });
export const keepLook = (l: Look) => write('look', l);

export const SPEEDS = [0.5, 1, 2, 4, 8];
export const speed = () => { const v = read<number>('speed', 1); return SPEEDS.includes(v) ? v : 1; };
export const keepSpeed = (v: number) => write('speed', v);
