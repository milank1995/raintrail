'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { FAMOUS } from '@/lib/rivers';
import { forgetJourneys, journeys, starJourney, type Journey } from '@/lib/keep';
import type { LngLat } from '@/lib/types';
import { Icon } from './Icon';
import Mark from './Mark';

type Page = 'top' | 'rivers' | 'journeys' | 'about';
const TITLE: Record<Page, string> = { top: 'RainTrail', rivers: 'Famous rivers', journeys: 'My journeys', about: 'About RainTrail' };
const n = (v: number) => Math.round(v).toLocaleString('en-IN');

export default function Menu({ onClose, onGo, onRandom }: { onClose: () => void; onGo: (at: LngLat, name: string) => void; onRandom: () => void }) {
  const d = useRef<HTMLDialogElement>(null), top = useRef<HTMLHeadingElement>(null);
  const [page, setPage] = useState<Page>('top');
  const [list, setList] = useState<Journey[]>(journeys);
  const [note, setNote] = useState('');
  useEffect(() => { const el = d.current; if (el && !el.open) el.showModal(); }, []);
  const turn = (p: Page) => { setPage(p); d.current?.scrollTo(0, 0); top.current?.focus(); };
  const go = (at: LngLat, name: string) => { onGo(at, name); d.current?.close(); };
  const tell = async () => {
    const what = { title: 'RainTrail', text: 'Where does a raindrop go? Follow one from your town to the sea.', url: location.origin };
    try { if (navigator.share) await navigator.share(what); else { await navigator.clipboard.writeText(`${what.text} ${what.url}`); setNote('Link copied.'); } } catch { /* closed by the user */ }
  };
  const row = (icon: Parameters<typeof Icon>[0]['name'], name: string, about: string, act: () => void, more = true) => (
    <li><button onClick={act}><Icon name={icon} /><span><b>{name}</b><small>{about}</small></span>{more && <Icon name="next" />}</button></li>
  );
  const link = (href: string, text: ReactNode) => <a href={href} target="_blank" rel="noreferrer">{text}</a>;

  return (
    <dialog ref={d} className="menu" aria-label="Menu" onClose={onClose} onClick={e => { if (e.target === d.current) d.current?.close(); }}>
      <div className="inner">
        <div className="bar">
          {page === 'top' ? <Mark /> : <button className="round" onClick={() => turn('top')} aria-label="Back to the menu"><Icon name="prev" /></button>}
          <h2 ref={top} tabIndex={-1}>{TITLE[page]}</h2>
          <button className="round" onClick={() => d.current?.close()} aria-label="Close the menu"><Icon name="close" /></button>
        </div>

        {page === 'top' && (
          <ul className="rows">
            {row('river', 'Famous rivers', 'Ganga, Narmada, Kaveri and more', () => turn('rivers'))}
            {row('star', 'My journeys', list.length ? `${list.length} on this device` : 'The places you try are kept here', () => turn('journeys'))}
            {row('dice', 'Random place', 'Let a raindrop fall anywhere', () => { onRandom(); d.current?.close(); }, false)}
            {row('share', 'Tell a friend', note || 'Send a link to RainTrail', () => void tell(), false)}
            {row('info', 'About', 'How it works, and where the data comes from', () => turn('about'))}
          </ul>
        )}

        {page === 'rivers' && <ul className="rows">{FAMOUS.map(r => <li key={r.river}><button onClick={() => go(r.at, r.from)}><Icon name="river" /><span><b>{r.river}</b><small>{r.from} to the {r.end}, {n(r.km)} km</small></span></button></li>)}</ul>}

        {page === 'journeys' && (list.length ? (
          <>
            <ul className="rows">{list.map(j => (
              <li key={j.name + j.at} className="two">
                <button onClick={() => go(j.at, j.name)}><Icon name="pin" /><span><b>{j.name}</b><small>To the {j.end}, {n(j.km)} km</small></span></button>
                <button className="star" aria-pressed={!!j.saved} onClick={() => setList(starJourney(j))} aria-label={j.saved ? `Remove ${j.name} from saved` : `Save ${j.name}`}><Icon name="star" /></button>
              </li>
            ))}</ul>
            {list.some(j => !j.saved) && <button className="quiet forget" onClick={() => setList(forgetJourneys())}>Clear all but the starred ones</button>}
          </>
        ) : <p className="empty">Nothing here yet. Search for a town or tap the map, and the journey is kept here, on this device only.</p>)}

        {page === 'about' && (
          <div className="about">
            <p>RainTrail follows one raindrop from the place where it falls, along the real rivers, until it reaches the sea or dries up in the desert.</p>
            <h3>How the way is found</h3>
            <p>The river lines come from public maps. Which way each river runs, and which river it joins, was worked out by computer from the height of the land. Some small streams may be wrong.</p>
            <p>This is for learning and exploring. Do not use it for flood, irrigation or official decisions.</p>
            <h3>Your location</h3>
            <p>It is read only when you press the location button, rounded to about one kilometre, and used only to find the river. RainTrail does not save it, though the web host may keep ordinary access logs for a while. Your journeys are kept in this browser.</p>
            <h3>Data and thanks</h3>
            <ul>
              <li>Rivers: India-WRIS, by way of {link('https://github.com/ramSeraph/indian_water_features', 'indian_water_features')} and {link('https://datameet.org', 'DataMeet')}</li>
              <li>Satellite: {link('https://cloudless.eox.at', 'EOxCloudless')} by EOX IT Services GmbH (contains modified Copernicus Sentinel data 2016), CC BY 4.0</li>
              <li>Heights: {link('https://github.com/tilezen/joerd/blob/master/docs/attribution.md', 'Terrain Tiles')}</li>
              <li>Towns: {link('https://www.geonames.org', 'GeoNames')}, CC BY 4.0. State borders: MapSVG, CC BY 4.0</li>
              <li>Coast and rivers outside India: Natural Earth. Ways out to sea: © {link('https://www.openstreetmap.org/copyright', 'OpenStreetMap contributors')}</li>
              <li>Map engine: MapLibre GL JS. Font: Anek Latin by Ek Type</li>
            </ul>
          </div>
        )}
      </div>
    </dialog>
  );
}
