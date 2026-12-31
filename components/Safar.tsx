'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Map as MapLibre, Marker, LngLatBounds, setWorkerUrl, type GeoJSONSource, type LngLatLike } from 'maplibre-gl';
import { DIM, mapStyle, raise, SATELLITE, setLook, showJourney, slow, TERRAIN, wetUntil } from '@/lib/mapStyle';
import { ground } from '@/lib/ground.mjs';
import { Ride } from '@/lib/ride';
import { decode } from '@/lib/polyline';
import { from, the } from '@/lib/names';
import { addJourney, keepLook, keepSpeed, look as keptLook, LOOK, speed as keptSpeed, type Look } from '@/lib/keep';
import type { LngLat, Town, Trip } from '@/lib/types';
import Search from './Search';
import RiverRuler, { type RulerHandle } from './RiverRuler';
import WhySheet from './WhySheet';
import ShareSheet from './ShareSheet';
import Mark from './Mark';
import MapTools from './MapTools';
import SpeedPick from './SpeedPick';
import Menu from './Menu';
import { Icon } from './Icon';

const WORKER = new URL('maplibre-gl/dist/maplibre-gl-worker.mjs', import.meta.url);
setWorkerUrl(WORKER.toString());

/** valley: the terrain was missing, so asking again soon. lost: it is still missing. */
type Phase = 'idle' | 'loading' | 'valley' | 'lost' | 'flying' | 'riding' | 'end';
const RETRIES = 2, RETRY_AFTER = 2000;
const INDIA: [LngLat, LngLat] = [[68, 7.4], [97.4, 36.2]];
const STORIES: { label: string; name: string; at: LngLat }[] = [
  { label: 'Across the Deccan on the Godavari', name: 'Trimbakeshwar', at: [73.532, 19.934] },
  { label: 'From the Himalayas with the Ganga', name: 'Rishikesh', at: [78.29, 30.1] },
  { label: 'Down the Indus from Leh', name: 'Leh', at: [77.58, 34.16] },
];
/** Space the opening title needs. On a wide screen it sits over the Arabian Sea; on a phone, below the map. */
const room = () => innerWidth > 760 ? { top: 24, bottom: 12, left: Math.min(300, innerWidth * 0.26), right: 10 } : { top: 66, bottom: 230, left: 2, right: 2 };
/** Ask for the ground around a place at once, so that it is in the browser by the time the camera lands. */
function fetchGround([lng, lat]: LngLat, photo: boolean) {
  const coarse = slow() ? 1 : 0;
  for (const [url, z, r] of [[SATELLITE, 12 - coarse, 1], [TERRAIN, 10 - coarse, 0]] as const) {
    if (url === SATELLITE && !photo) continue;
    const n = 2 ** z, x = Math.floor(((lng + 180) / 360) * n), y = Math.floor(((1 - Math.log(Math.tan(lat * Math.PI / 180) + 1 / Math.cos(lat * Math.PI / 180)) / Math.PI) / 2) * n);
    for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) void fetch(url.replace('{z}', `${z}`).replace('{x}', `${x + a}`).replace('{y}', `${y + b}`)).then(q => q.blob()).catch(() => {});
  }
}
/** Waits until the route line is on the map, but never past the given moment. */
async function lineDrawn(m: MapLibre, until: number, stale: () => boolean) {
  while (!stale() && performance.now() < until && !m.isSourceLoaded('trip') && !m.queryRenderedFeatures({ layers: ['trip'] }).length) await new Promise(ok => setTimeout(ok, 50));
}
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export default function Safar() {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<MapLibre | null>(null);
  const ride = useRef<Ride | null>(null);
  const marker = useRef<Marker | null>(null);
  const held = useRef<Ride | null>(null);
  const covered = useRef(false); // a panel is open over the map
  const ruler = useRef<RulerHandle>(null);
  const job = useRef(0);
  const origin = useRef<{ center: LngLatLike; zoom: number; pitch: number; bearing: number } | null>(null); // the view before the first of several quick taps
  const asked = useRef<{ at: LngLat; name?: string } | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [trip, setTrip] = useState<Trip | null>(null);
  const [km, setKm] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [following, setFollowing] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [towns, setTowns] = useState<Town[]>([]);
  const [message, setMessage] = useState('');
  const [sheet, setSheet] = useState<'why' | 'share' | null>(null);
  const [failed, setFailed] = useState(false);
  const [menu, setMenu] = useState(false);
  const [look, setLookState] = useState<Look>(LOOK);
  const [flat, setFlat] = useState(false);
  const [tilted, setTilted] = useState(false); // how the map stands right now, whatever tilted it
  const [finding, setFinding] = useState(false);
  const [ready, setReady] = useState(false); // the opening map is drawn
  const view = useRef({ flat: false, photo: true }); // the same, for code that runs outside React

  const showAll = useCallback((path: LngLat[], ms = 2600) => {
    const b = new LngLatBounds(path[0], path[0]);
    path.forEach(p => b.extend(p));
    const wide = innerWidth > 760;
    map.current?.fitBounds(b, { padding: { top: 90, bottom: wide ? 300 : 320, left: wide ? 70 : 34, right: wide ? 70 : 34 }, pitch: view.current.flat ? 0 : 28, bearing: 0, duration: calm() ? 0 : ms, maxZoom: 12 });
  }, []);

  const clearRoute = useCallback(() => {
    for (const id of ['trip', 'wet', 'start']) (map.current?.getSource(id) as GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features: [] });
  }, []);

  const begin = useCallback(async (at: LngLat, name?: string) => {
    const m = map.current;
    if (!m) return;
    const id = ++job.current;
    asked.current = { at, name };
    ride.current?.stop(); ride.current = null;
    setSheet(null); setMessage(''); setPhase('loading'); setPlaying(false); setFollowing(true); setKm(0);
    marker.current?.setLngLat(at).addTo(m);
    marker.current?.getElement().setAttribute('data-fall', String(id));
    // fly there right away: the route is found on the way
    const before = origin.current ??= { center: m.getCenter(), zoom: m.getZoom(), pitch: m.getPitch(), bearing: m.getBearing() };
    let landed: Promise<unknown> = Promise.resolve();
    if (!calm()) {
      raise(m); fetchGround(at, view.current.photo);
      m.flyTo({ center: at, zoom: 11.2, bearing: 0, pitch: view.current.flat ? 0 : 50, duration: 3000, curve: 1.4, essential: true });
      landed = new Promise(ok => m.once('moveend', ok));
    }
    const q = new URLSearchParams({ lat: `${+at[1].toFixed(4)}`, lng: `${+at[0].toFixed(4)}`, ...(name ? { n: name } : {}) });
    let t: Trip;
    try {
      for (let tries = 0; ; tries++) {
        const r = await fetch(`/api/safar?${q}`, { cache: 'no-cache' }); // always ask again, so an updated route shows at once
        const body = await r.json();
        if (id !== job.current) return;
        if (!r.ok) throw new Error(body.error);
        if (body.sure !== false) { t = body; break; }
        // the terrain could not be read, so this route is a guess: never show it
        clearRoute(); setTrip(null);
        if (tries === RETRIES) { origin.current = null; setPhase('lost'); return; }
        setPhase('valley');
        await new Promise(ok => setTimeout(ok, RETRY_AFTER));
        if (id !== job.current) return;
      }
    } catch (e) {
      if (id !== job.current) return;
      setMessage(e instanceof Error && e.message ? e.message : 'Could not find the route. Check your internet and try again.');
      marker.current?.remove(); setPhase('idle'); setTrip(null); clearRoute();
      if (calm()) { origin.current = null; return; }
      m.easeTo({ ...before, duration: 900 });
      m.once('moveend', () => { if (id === job.current) origin.current = null; });
      return;
    }
    const path = decode(t.path);
    history.replaceState(null, '', `?${q}`);
    setTrip(t); setPhase('flying');
    addJourney({ name: t.name, at, end: t.end, km: t.km });
    let seen = -1;
    const r = new Ride(m, t, path, p => marker.current?.setLngLat(p), at => {
      ruler.current?.move(at);
      const now = performance.now();
      if (now - seen > 160 || at === t.km) { seen = now; setKm(at); }
    }, () => { setPlaying(false); setPhase('end'); ride.current?.pause(); setFollowing(false); if (ride.current) ride.current.following = false; showAll(path, 3800); });
    ride.current = r; Object.assign(r, view.current); r.speed = keptSpeed(); setSpeed(r.speed);
    const coordinates = r.drawn();
    for (const id of ['trip', 'wet']) (m.getSource(id) as GeoJSONSource).setData({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates } });
    (m.getSource('start') as GeoJSONSource).setData({ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: coordinates[0] } });
    if (calm()) { origin.current = null; r.following = false; setFollowing(false); showAll(path); setPhase('riding'); return; }
    void landed.then(async () => {
      if (id !== job.current) return;
      // a short moment for the ground to sharpen; the ride starts slowly and eases off by itself while tiles are missing
      const sharp = m.areTilesLoaded() ? null : Promise.race([new Promise(ok => m.once('idle', ok)), new Promise(ok => setTimeout(ok, 700))]);
      // on a slow connection the route line may come later than the camera: hold the drop for it, two seconds at most
      await Promise.all([sharp, lineDrawn(m, performance.now() + 2000, () => id !== job.current)]);
      if (id !== job.current || ride.current !== r) return;
      origin.current = null;
      r.follow(); setPhase('riding');
      if (covered.current) held.current = r; // starts when the panel closes
      else { r.play(); setPlaying(true); }
    });
  }, [showAll, clearRoute]);

  useEffect(() => {
    let m: MapLibre;
    void fetch('/api/safar?warm').catch(() => {});
    // a link to a journey starts at its place, without the map of all India first
    const q = new URLSearchParams(location.search), lat = Number(q.get('lat') || NaN), lng = Number(q.get('lng') || NaN);
    const shared: LngLat | null = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) < 80 && Math.abs(lng) <= 180 ? [lng, lat] : null;
    try {
      m = new MapLibre({
        container: box.current!, style: mapStyle(location.origin), ...(shared ? { center: shared, zoom: 6 } : { bounds: INDIA, fitBoundsOptions: { padding: room() } }),
        transformRequest: url => ({ url: ground(url, location.origin) }),
        maxPitch: 76, minZoom: 3, maxZoom: 14.5, pixelRatio: Math.min(devicePixelRatio, innerWidth < 760 ? 1.75 : 2), attributionControl: { compact: true },
        fadeDuration: 200, maxTileCacheZoomLevels: 6, canvasContextAttributes: { antialias: false /* costs a third of each frame on older laptops, and the terrain hides the difference */, powerPreference: 'high-performance' }, dragRotate: true,
      });
    } catch { setFailed(true); return; }
    map.current = m;
    const el = document.createElement('div');
    el.className = 'drop'; el.innerHTML = '<i></i><i></i><svg viewBox="0 0 40 54" aria-hidden="true"><path d="M20 2C20 2 4 24 4 35a16 16 0 0 0 32 0C36 24 20 2 20 2Z"/><path d="M12 34a8.5 8.5 0 0 0 7 9" fill="none"/></svg>';
    marker.current = new Marker({ element: el, anchor: 'bottom', opacityWhenCovered: '0.4' });
    m.on('click', e => { void begin([e.lngLat.lng, e.lngLat.lat]); });
    const free = (e: { originalEvent?: unknown }) => { if (e.originalEvent && ride.current?.following) { ride.current.following = false; m.setCenterClampedToGround(true); setFollowing(false); } };
    m.on('pitchend', () => setTilted(m.getPitch() > 10));
    m.on('dragstart', free); m.on('rotatestart', free); m.on('pitchstart', free); m.on('wheel', free); m.on('touchmove', e => { if (e.points.length > 1) free(e); });
    // the credits stay folded as sources add theirs, until someone opens them
    const credits = box.current!.querySelector<HTMLElement>('.maplibregl-ctrl-attrib');
    let opened = false;
    credits?.addEventListener('click', () => { opened = true; });
    const fold = () => { if (!opened) { credits?.classList.remove('maplibregl-compact-show'); credits?.removeAttribute('open'); } };
    m.on('sourcedata', fold); m.on('styledata', fold); m.on('idle', fold);
    m.once('load', () => setReady(true));
    // the style is enough to begin; 'load' would also wait for every tile
    m.once('style.load', () => {
      const mine = keptLook(); setLookState(mine); setLook(m, mine); view.current.photo = mine.ground === 'satellite';
      if (process.env.NODE_ENV !== 'production' || location.hash === '#test') (window as unknown as Record<string, unknown>).nadi = { map: m, ride };
      void fetch('/towns.json').then(r => r.json()).then((list: Town[]) => {
        setTowns(list);
        (m.getSource('towns') as GeoJSONSource)?.setData({ type: 'FeatureCollection', features: list.map(([n, w, lng, lat]) => ({ type: 'Feature', properties: { n, w }, geometry: { type: 'Point', coordinates: [lng, lat] } })) });
      }).catch(() => {});
      if (shared) void begin(shared, q.get('n') ?? undefined);
    });
    const pauseHidden = () => { if (document.hidden && ride.current?.playing) { ride.current.pause(); setPlaying(false); } };
    document.addEventListener('visibilitychange', pauseHidden);
    return () => { document.removeEventListener('visibilitychange', pauseHidden); job.current++; ride.current?.stop(); m.remove(); map.current = null; };
  }, [begin]);

  // other countries are dark only on the opening map; a ride may well go through them
  useEffect(() => { const m = map.current; if (m?.getLayer('outside')) m.setPaintProperty('outside', 'fill-opacity', phase === 'idle' ? DIM : 0); }, [phase]);

  // the whole journey at once: its end, or the picture to share
  const whole = phase === 'end' || sheet === 'share';
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    showJourney(m, whole);
    if (whole && m.getLayer('wet')) m.setPaintProperty('wet', 'line-gradient', wetUntil(1));
    else ride.current?.repaint();
  }, [whole]);

  const changeLook = (l: Look) => {
    setLookState(l); keepLook(l); view.current.photo = l.ground === 'satellite';
    if (ride.current) ride.current.photo = view.current.photo;
    if (map.current) setLook(map.current, l);
  };
  // with no ride on screen the button turns the map itself, which opens seen from above
  const riding = phase === 'flying' || phase === 'riding' || phase === 'end';
  const tilt = () => {
    if (!riding) { if (map.current) raise(map.current); setTilted(!tilted); map.current?.easeTo({ pitch: tilted ? 0 : 50, duration: calm() ? 0 : 900 }); return; }
    const f = !flat, r = ride.current;
    setFlat(f); view.current.flat = f;
    if (r) r.flat = f;
    if (r?.following && phase === 'riding') { r.start(); return; } // the ride's own camera tilts by itself
    map.current?.easeTo({ pitch: f ? 0 : phase === 'end' ? 28 : 50, duration: calm() ? 0 : 900 });
  };
  const find = () => {
    if (!navigator.geolocation) { setMessage('This browser cannot tell where you are. Search for your town instead.'); return; }
    setFinding(true); setMessage('');
    navigator.geolocation.getCurrentPosition(p => {
      setFinding(false);
      // about one kilometre: enough for the river, and a shared link does not point at a home
      void begin([Math.round(p.coords.longitude * 100) / 100, Math.round(p.coords.latitude * 100) / 100]);
    }, e => {
      setFinding(false);
      setMessage(e.code === e.PERMISSION_DENIED ? 'Location is turned off for this site. Allow it in your browser, or search for your town.' : 'Could not find where you are. Search for your town instead.');
    }, { maximumAge: 600000, timeout: 15000 });
  };

  const toggle = useCallback(() => {
    const r = ride.current;
    if (!r) return;
    if (r.playing) { r.pause(); setPlaying(false); return; }
    if (phase === 'end') { r.follow(); setFollowing(true); setPhase('riding'); }
    r.play(); setPlaying(true);
  }, [phase]);
  useEffect(() => { covered.current = menu || !!sheet; }, [menu, sheet]);
  const rejoin = () => { ride.current?.follow(); setFollowing(true); };
  // a panel over the map holds the ride; it goes on by itself afterwards, but only if it was moving
  const hold = () => { const r = ride.current; held.current = r?.playing ? r : null; r?.pause(); setPlaying(false); };
  const release = () => { const r = held.current; held.current = null; if (r && r === ride.current) { r.play(); setPlaying(true); } };
  // the card needs the whole river in view, so the camera is let go first
  const openShare = () => { hold(); if (ride.current) ride.current.following = false; setFollowing(false); setSheet('share'); };
  const pace = (v: number) => { setSpeed(v); keepSpeed(v); if (ride.current) ride.current.speed = v; };
  const seek = useCallback((v: number) => { const r = ride.current; if (!r) return; if (phase === 'end') setPhase('riding'); if (!r.following) { r.follow(); setFollowing(true); } r.seek(v); setKm(v); }, [phase]);
  const home = () => {
    job.current++; origin.current = null; ride.current?.stop(); ride.current = null; marker.current?.remove(); setTrip(null); setPhase('idle'); setSheet(null); history.replaceState(null, '', '/');
    clearRoute(); setTilted(false);
    map.current?.fitBounds(INDIA, { pitch: 0, bearing: 0, duration: calm() ? 0 : 2200, padding: room() });
  };
  const anywhere = () => { if (!towns.length) return; const t = towns[Math.floor(Math.random() * towns.length)]; void begin([t[2], t[3]], t[0]); };

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest('input, textarea, button, dialog')) return;
      if (e.code === 'Space' && trip) { e.preventDefault(); toggle(); }
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [trip, toggle]);

  const now = useMemo(() => {
    if (!trip) return null;
    const river = [...trip.rivers].reverse().find(r => km >= r.from) ?? trip.rivers[0];
    const next = trip.events.find(e => e.km > km + 0.5);
    const passed = [...trip.events].reverse().find(e => e.km <= km && km - e.km < Math.max(8, trip.km / 70) && e.kind !== 'start');
    return { river: river?.name ?? trip.name, next, passed };
  }, [trip, km]);
  const n = (v: number) => Math.round(v).toLocaleString('en-IN');

  return (
    <main data-phase={phase}>
      {/* the map's worker draws every line and name: ask for it with the page, not only once the map starts */}
      <link rel="modulepreload" href={WORKER.pathname} />
      <div ref={box} className="map" role="region" aria-label="3D map of India. Tap anywhere to let a raindrop fall." />
      {failed && <p className="failed">The 3D map does not work on this device. Update your browser or try another device.</p>}
      {/* India at once, while the map itself loads; it sits exactly where the map will draw it */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <div className="poster" data-on={(phase === 'idle' && !ready) || undefined} aria-hidden="true"><img src="/india.webp" alt="" width={720} height={770} fetchPriority="high" /></div>
      <div className="shade" aria-hidden="true" />

      <header>
        <button className="brand" onClick={home} aria-label="RainTrail, back to the start"><Mark /><span>RainTrail</span></button>
        <Search towns={towns} onPick={t => void begin([t[2], t[3]], t[0])} />
        <button className="round" onClick={() => { hold(); setMenu(true); }} aria-label="Open the menu" title="Menu"><Icon name="menu" /></button>
      </header>

      <MapTools look={look} onLook={changeLook} flat={riding ? flat : !tilted} onFlat={tilt} finding={finding} onFind={find} />

      {message && <p className="toast" role="alert">{message}</p>}

      {phase === 'idle' && (
        <section className="hello">
          <h1>Where does a raindrop go?</h1>
          <p>Tap anywhere in India and follow a raindrop, river by river, to the sea.</p>
          <div className="stories">{STORIES.map(s => <button key={s.name} onClick={() => void begin(s.at, s.name)}><Icon name="play" /><span><b>{s.name}</b>{s.label}</span></button>)}</div>
        </section>
      )}
      {phase === 'loading' && <p className="wait" role="status">Finding the way</p>}
      {phase === 'valley' && <p className="wait" role="status">Finding the valley...</p>}
      {phase === 'lost' && (
        <div className="wait lost" role="alert">
          <p>Could not load the terrain. Please try again.</p>
          <button className="solid" onClick={() => { const a = asked.current; if (a) void begin(a.at, a.name); }}>Try again</button>
        </div>
      )}

      {trip && phase !== 'idle' && phase !== 'loading' && phase !== 'valley' && phase !== 'lost' && now && (
        <section className="ride" aria-label="Journey">
          {!following && phase === 'riding' && <button className="chip" onClick={rejoin}><Icon name="back" />Back to the drop</button>}
          <div className="now">
            <div className="where">
              {phase === 'end' ? (
                <><h2>{trip.end}</h2><p><span>{n(trip.km)} km from {from(trip.name)}</span><span className="next">{trip.endNote}</span></p></>
              ) : phase === 'flying' ? (
                <><h2>{trip.name}</h2><p><span>{n(trip.km)} km to {the(trip.end)}</span></p></>
              ) : (
                <><h2 key={now.river}>{now.river}</h2>
                  <p>{now.passed ? <b>{now.passed.name}</b> : <span>{n(km)} of {n(trip.km)} km</span>}{now.next && <span className="next">Next: {now.next.name}, {n(now.next.km - km)} km</span>}</p></>
              )}
            </div>
            <div className="buttons">
              {trip.why && <button className="quiet" onClick={() => { hold(); setSheet('why'); }}><Icon name="why" />Why not the {trip.why.sea}?</button>}
              <button className={phase === 'end' ? 'solid' : 'quiet'} onClick={openShare} disabled={phase === 'flying'}><Icon name="share" />Share</button>
            </div>
          </div>
          <div className="deck">
            <button className="play" onClick={toggle} disabled={phase === 'flying'} aria-label={playing ? 'Pause' : phase === 'end' ? 'Play again' : 'Play'}><Icon name={playing ? 'pause' : phase === 'end' ? 'again' : 'play'} /></button>
            <RiverRuler ref={ruler} trip={trip} onSeek={seek} disabled={phase === 'flying'} />
            <SpeedPick speed={speed} onSpeed={pace} />
          </div>
        </section>
      )}

      {menu && <Menu onClose={() => { setMenu(false); release(); }} onGo={(at, name) => void begin(at, name)} onRandom={anywhere} />}
      {sheet === 'why' && trip?.why && <WhySheet trip={trip} onClose={() => { setSheet(null); release(); }} />}
      {sheet === 'share' && trip && <ShareSheet trip={trip} map={map} photo={look.ground === 'satellite'} onClose={() => { setSheet(null); if (phase === 'riding') rejoin(); release(); }} />}
    </main>
  );
}
