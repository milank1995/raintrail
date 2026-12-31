import type { Map as MapLibre, StyleSpecification, ExpressionSpecification } from 'maplibre-gl';
import type { Look } from './keep';
import { ENGLISH } from './names';

export const SATELLITE = 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg';
export const TERRAIN = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
export const EXAGGERATION = 1.25;
/** On a slow connection each tile covers four times the ground: softer, but there in time. */
export const slow = () => { const c = typeof navigator === 'undefined' ? undefined : (navigator as { connection?: { saveData?: boolean; effectiveType?: string } }).connection; return !!c && (!!c.saveData || /2g|3g/.test(c.effectiveType ?? '')); };
/** The ground has height only once something tilts the map: the opening map is seen from straight above. */
export function raise(map: MapLibre) { if (!map.getTerrain() && map.getSource('terrain')) map.setTerrain({ source: 'terrain', exaggeration: EXAGGERATION }); }
/** How dark everything outside India is on the opening map. */
export const DIM = 0.55;

const STATES: [string, number, number][] = [
  ['Rajasthan', 26.6, 73.6], ['Gujarat', 22.7, 71.4], ['Maharashtra', 19.4, 76.1], ['Madhya Pradesh', 23.6, 78.3], ['Uttar Pradesh', 27.1, 80.4], ['Bihar', 25.8, 85.8],
  ['Jharkhand', 23.7, 85.6], ['West Bengal', 23.3, 87.6], ['Odisha', 20.6, 84.3], ['Chhattisgarh', 21.6, 82], ['Telangana', 17.9, 79.1], ['Andhra Pradesh', 15.4, 79],
  ['Karnataka', 14.7, 76.2], ['Goa', 15.35, 74.1], ['Kerala', 10.4, 76.5], ['Tamil Nadu', 11, 78.4], ['Punjab', 30.9, 75.4], ['Haryana', 29.2, 76.4], ['Himachal Pradesh', 32, 77.3],
  ['Uttarakhand', 30, 79.2], ['Jammu and Kashmir', 33.7, 74.9], ['Ladakh', 34.6, 77.6], ['Sikkim', 27.6, 88.45], ['Assam', 26.4, 92.9], ['Arunachal Pradesh', 28.2, 94.6],
  ['Nagaland', 26.1, 94.5], ['Manipur', 24.7, 93.8], ['Mizoram', 23.2, 92.8], ['Tripura', 23.7, 91.7], ['Meghalaya', 25.5, 91.2],
];

// r grows by 4 each time the length of river upstream doubles
const width: ExpressionSpecification = ['interpolate', ['exponential', 1.35], ['zoom'],
  4, ['interpolate', ['linear'], ['get', 'r'], 34, 0.45, 44, 0.9, 60, 2.4],
  8, ['interpolate', ['linear'], ['get', 'r'], 14, 0.4, 32, 1.1, 60, 4],
  12, ['interpolate', ['linear'], ['get', 'r'], 0, 0.8, 32, 3, 60, 9]];

const WATER = '#1fa8dc', CLEAR = '#1fa8dc00';
/** Blue water up to a share of the route's length: 0 is none of it, 1 all of it. */
export function wetUntil(share: number): ExpressionSpecification {
  const at = Math.max(0.000001, Math.min(0.999999, share));
  // the round caps lie at the very ends, so there both sides get the same colour
  return ['step', ['line-progress'], share <= 0 ? CLEAR : WATER, at, share >= 1 ? WATER : CLEAR];
}

const RIVERS: ExpressionSpecification = ['interpolate', ['linear'], ['get', 'r'], 0, 0.55, 40, 0.9];
const LINE = {
  'trip-edge': ['interpolate', ['linear'], ['zoom'], 4, 6, 12, 14], trip: ['interpolate', ['linear'], ['zoom'], 4, 3, 12, 7], wet: ['interpolate', ['linear'], ['zoom'], 4, 2, 12, 5],
} satisfies Record<string, ExpressionSpecification>;
const BOLD = { 'trip-edge': 14, trip: 9, wet: 5.5 };

/**
 * The whole journey seen at once, at its end and on the share card: the route is bold, and
 * other rivers step back. Otherwise a blue route is lost among a hundred blue rivers.
 */
export function showJourney(map: MapLibre, on: boolean) {
  if (!map.getLayer('wet')) return;
  for (const id of ['trip-edge', 'trip', 'wet'] as const) map.setPaintProperty(id, 'line-width', on ? BOLD[id] : LINE[id]);
  map.setPaintProperty('rivers', 'line-opacity', on ? 0.28 : RIVERS);
  map.setPaintProperty('river-names', 'text-opacity', on ? 0 : 1);
  map.setPaintProperty('state-names', 'text-opacity', on ? 0.45 : 0.9);
  map.setPaintProperty('town-names', 'text-opacity', on ? 0.85 : 1);
  // names stand above their place, so they do not cover the route
  map.setLayoutProperty('town-names', 'text-anchor', on ? 'bottom' : 'center');
  map.setLayoutProperty('town-names', 'text-offset', on ? [0, -0.55] : [0, 0]);
  map.setLayoutProperty('start', 'visibility', on ? 'visible' : 'none');
}

/** What the person chose to see. */
export function setLook(map: MapLibre, look: Look) {
  if (!map.getLayer('wet')) return;
  const show = (id: string, on: boolean) => map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
  show('satellite', look.ground === 'satellite');
  show('relief', look.ground === 'relief'); show('shadow', look.ground === 'relief');
  show('town-names', look.towns);
  show('rivers', look.rivers); show('river-names', look.rivers);
  show('states', look.states); show('state-names', look.states);
}

export function mapStyle(origin: string): StyleSpecification {
  const size = slow() ? 512 : 256;
  return {
    version: 8,
    // No glyphs: MapLibre then draws labels with the page's own web fonts (see globals.css).
    sources: {
      satellite: { type: 'raster', tiles: [SATELLITE], tileSize: size, maxzoom: 14, attribution: '<a href="https://s2maps.eu">Sentinel-2 cloudless</a> by EOX (Copernicus Sentinel data 2016), CC BY 4.0' },
      terrain: { type: 'raster-dem', tiles: [TERRAIN], tileSize: size, maxzoom: 12, encoding: 'terrarium', attribution: '<a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">Terrain Tiles</a>' },
      // the same tiles again: the map wants its own source for shading, apart from the 3D ground
      heights: { type: 'raster-dem', tiles: [TERRAIN], tileSize: 256, maxzoom: 12, encoding: 'terrarium' },
      rivers: { type: 'vector', tiles: [`${origin}/tiles/{z}/{x}/{y}.pbf`], minzoom: 3, maxzoom: 9, attribution: 'Rivers: India-WRIS' },
      states: { type: 'geojson', data: `${origin}/states.json`, tolerance: 0.6 },
      outside: { type: 'geojson', data: `${origin}/outside.json`, tolerance: 0.6 },
      stateNames: { type: 'geojson', data: { type: 'FeatureCollection', features: STATES.map(([n, la, lo]) => ({ type: 'Feature', properties: { n }, geometry: { type: 'Point', coordinates: [lo, la] } })) } },
      towns: { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, attribution: 'Towns: GeoNames' },
      trip: { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, tolerance: 0.2 },
      start: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
      wet: { type: 'geojson', data: { type: 'FeatureCollection', features: [] }, tolerance: 0.2, lineMetrics: true },
    },
    sky: { 'sky-color': '#4f9cc4', 'horizon-color': '#e6efe9', 'fog-color': '#bcd6d8', 'fog-ground-blend': 0.35, 'horizon-fog-blend': 0.6, 'sky-horizon-blend': 0.8, 'atmosphere-blend': 0 },
    layers: [
      { id: 'base', type: 'background', paint: { 'background-color': '#0b2b35' } },
      { id: 'satellite', type: 'raster', source: 'satellite', paint: { 'raster-fade-duration': 0, 'raster-saturation': -0.06, 'raster-contrast': 0.03, 'raster-brightness-max': ['interpolate', ['linear'], ['zoom'], 4, 0.78, 9, 1] } },
      { id: 'relief', type: 'color-relief', source: 'heights', layout: { visibility: 'none' }, paint: { 'color-relief-color': ['interpolate', ['linear'], ['elevation'], -3000, '#0a2f47', -50, '#12506b', 0, '#1a5f78', 1, '#3f6b4a', 200, '#5b7d4c', 600, '#8a8a55', 1500, '#94704a', 3000, '#80695d', 4500, '#b9b4ae', 6000, '#f2f4f5'] } },
      { id: 'shadow', type: 'hillshade', source: 'heights', layout: { visibility: 'none' }, paint: { 'hillshade-exaggeration': 0.45, 'hillshade-shadow-color': '#04222e', 'hillshade-highlight-color': '#fff7df', 'hillshade-accent-color': '#04222e' } },
      { id: 'outside', type: 'fill', source: 'outside', paint: { 'fill-color': '#042430', 'fill-antialias': false, 'fill-opacity': DIM, 'fill-opacity-transition': { duration: 1200, delay: 0 } } },
      { id: 'states', type: 'line', source: 'states', maxzoom: 8, paint: { 'line-color': '#ffffff', 'line-opacity': ['interpolate', ['linear'], ['zoom'], 4, 0.5, 7, 0.32, 8, 0], 'line-width': ['interpolate', ['linear'], ['zoom'], 4, 0.6, 8, 1.1] } },
      { id: 'rivers', type: 'line', source: 'rivers', 'source-layer': 'rivers', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['interpolate', ['linear'], ['get', 'r'], 0, '#58b7d6', 60, '#8be4f7'], 'line-opacity': RIVERS, 'line-width': width } },
      { id: 'trip-edge', type: 'line', source: 'trip', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#04222e', 'line-opacity': 0.55, 'line-width': LINE['trip-edge'] } },
      { id: 'trip', type: 'line', source: 'trip', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': LINE.trip } },
      { id: 'wet', type: 'line', source: 'wet', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-gradient': wetUntil(0), 'line-width': LINE.wet } },
      { id: 'start', type: 'circle', source: 'start', layout: { visibility: 'none' }, paint: { 'circle-radius': 8, 'circle-color': '#ffb84d', 'circle-stroke-color': '#ffffff', 'circle-stroke-width': 3 } },
      { id: 'river-names', type: 'symbol', source: 'rivers', 'source-layer': 'rivers', minzoom: 5, filter: ['has', 'n'], layout: { 'symbol-placement': 'line', 'symbol-spacing': 420, 'text-field': ['coalesce', ['get', ['get', 'n'], ['literal', ENGLISH]], ['get', 'n']], 'text-font': ['Anek Latin Map'], 'text-size': ['interpolate', ['linear'], ['get', 'r'], 10, 14, 55, 20], 'symbol-sort-key': ['-', 0, ['get', 'r']], 'text-max-angle': 20, 'text-pitch-alignment': 'viewport', 'text-padding': 8 }, paint: { 'text-color': '#d9f7ff', 'text-halo-color': '#042430', 'text-halo-width': 1.6 } },
      { id: 'town-names', type: 'symbol', source: 'towns', filter: ['>=', ['get', 'w'], ['interpolate', ['linear'], ['zoom'], 4, 6.3, 6, 5.5, 8, 4.9, 10, 4.2, 12, 3]], layout: { 'text-field': ['get', 'n'], 'text-font': ['Anek Latin Map Bold'], 'text-size': ['interpolate', ['linear'], ['get', 'w'], 3, 14, 6.5, 19], 'symbol-sort-key': ['-', 0, ['get', 'w']], 'text-padding': 6 }, paint: { 'text-color': '#ffffff', 'text-halo-color': '#042430', 'text-halo-width': 1.8 } },
      { id: 'state-names', type: 'symbol', source: 'stateNames', maxzoom: 7, layout: { 'text-field': ['get', 'n'], 'text-font': ['Anek Latin Map'], 'text-size': ['interpolate', ['linear'], ['zoom'], 4, 14, 7, 20], 'text-letter-spacing': 0.06, 'text-padding': 4 }, paint: { 'text-color': '#fff6d8', 'text-opacity': 0.9, 'text-halo-color': '#042430', 'text-halo-width': 1.4 } },
    ],
  };
}
