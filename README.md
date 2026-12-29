# Nadi Safar

India mein kahin bhi boond girao, aur 3D mein uske saath nadi-nadi hote hue samudra tak chalo.

## Chalao

Node.js 20.9 ya naya chahiye.

```bash
npm install
npm run dev        # http://localhost:3000
```

Live jaisi speed dekhne ke liye `npm run build` aur phir `npm start`. `npm run dev` dheema hota hai.

## Kya kahan hai

| File | Kaam |
|---|---|
| `lib/ride.ts` | 3D camera. Boond asli nadi par chalti hai, camera uski smooth copy par |
| `lib/mapStyle.ts` | Satellite, terrain, nadiyan, naam aur rang |
| `lib/server/rivers.ts` | Boond ka raasta, sheher, dams aur "kyun nahi gayi" |
| `app/api/safar/route.ts` | `GET /api/safar?lat=18.52&lng=73.86&n=Pune` |
| `components/` | Screen ke hisse. `RiverRuler` nadi ki dhalaan wali timeline hai |
| `data/` | Nadiyon ka juda hua network (server par hi rehta hai) |
| `public/tiles/` | Nadiyon ki map tiles. Dobara banane ke liye `npm run tiles` |

## Data aur licence

- Nadiyan: India-WRIS, `ramSeraph/indian_water_features` ke zariye. Wahan CC0 likha hai; launch se pehle India-WRIS ki sharten khud check karein. Kaunsi nadi kisme milti hai aur bahaav ki disha is project mein computer se nikali gayi hai.
- Satellite: Sentinel-2 cloudless 2016 by EOX, CC BY 4.0. Zyada traffic se pehle EOX ke public server ki limits check karein.
- Oonchai: Terrain Tiles (Mapzen/Tilezen) on AWS.
- India ke bahar ki nadiyan aur samudra tat: Natural Earth. Sheher: GeoNames, CC BY 4.0. Rajya ki seema: MapSVG, CC BY 4.0.
- Map engine: MapLibre GL JS. Fonts: Rozha One, Mukta (OFL).

## Launch

GitHub par daal kar Vercel se jodo; koi API key nahi chahiye. `data/` folder API ke saath apne aap jaata hai (`next.config.ts`).

Ye seekhne aur dekhne ke liye hai. Baadh, sinchai ya kisi sarkari faisle ke liye iska istemaal na karein.
