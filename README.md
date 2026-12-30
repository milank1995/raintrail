# RainTrail

Tap anywhere in India and follow a raindrop in 3D, river by river, to the sea.

## Run it

You need Node.js 20.9 or newer.

```bash
npm install
npm run dev        # http://localhost:3000
```

To see it at its real speed, use `npm run build` and then `npm start`. `npm run dev` is slower.

## Where things are

| File | What it does |
|---|---|
| `lib/ride.ts` | The 3D camera. The drop runs on the true river; the camera follows a smoothed copy |
| `lib/mapStyle.ts` | Satellite, terrain, rivers, labels and colours |
| `lib/rivers.ts` | The famous rivers in the menu, each from near its source |
| `lib/keep.ts` | Keeps journeys, stars and the map layers in this browser only |
| `lib/names.ts` | English names for rivers and seas, and how they read in a sentence |
| `lib/server/rivers.ts` | The drop's route, towns, dams and "why not the other sea?" |
| `lib/server/downhill.mjs` | Finds the valley water takes to the nearest river, from terrain heights (needs internet) |
| `lib/server/spurs.mjs` | Cuts out stretches where the route would run back over itself |
| `data/bridges.json` | Valleys that replace straight joins in the river data. Run `npm run gaps` to rebuild it |
| `data/flow.json` | Which way each river runs, from terrain heights |
| `data/traced.json` | The last stretches of the Ganga, Brahmaputra, Meghna, Indus and Irrawaddy, traced from Sentinel-2 cloudless 2016 by EOX, CC BY 4.0 |
| `app/api/safar/route.ts` | `GET /api/safar?lat=18.52&lng=73.86&n=Pune` |
| `components/` | The parts of the screen. `RiverRuler` is the timeline shaped like the river's fall |
| `components/MapTools.tsx` | The buttons on the map: start where I am, map layers, and 2D or 3D |
| `components/Menu.tsx` | The menu: famous rivers, my journeys, random place, tell a friend and about |
| `data/` | The connected river network (stays on the server) |
| `public/tiles/` | Map tiles of the rivers. Run `npm run tiles` to rebuild them |
| `public/outside.json` | Everything outside India, darkened on the opening map. Run `npm run outside` to rebuild it |
| `public/towns.json` | Towns to search and show, with their state and other names. Run `npm run towns` to add those again |

Some names in `data/` and in the tiles are in Hindi. They are translated when they are shown, by `lib/names.ts`.

## Data and licences

- Rivers: India-WRIS, by way of `ramSeraph/indian_water_features`. It is marked CC0 there; check India-WRIS's own terms before launch. Which river joins which, and the direction of flow, were worked out by computer in this project.
- Satellite: Sentinel-2 cloudless 2016 by EOX, CC BY 4.0. Check the limits of EOX's public server before heavy traffic.
- Elevation: Terrain Tiles (Mapzen/Tilezen) on AWS.
- Rivers outside India and the coastline: Natural Earth. Ways out to sea (`data/sea-ways.json`): © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), ODbL. Towns: GeoNames, CC BY 4.0. State borders: MapSVG, CC BY 4.0.
- Map engine: MapLibre GL JS. Font: Anek Latin (OFL).

## Launch

Push it to GitHub and connect it to Vercel; no API key is needed. The `data/` folder ships with the API automatically (`next.config.ts`).

This is for learning and exploring. Do not use it for flood, irrigation or official decisions.
