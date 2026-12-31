import type { Metadata, Viewport } from 'next';
import '@fontsource/anek-latin/latin-400.css';
import '@fontsource/anek-latin/latin-500.css';
import '@fontsource/anek-latin/latin-600.css';
import '@fontsource/anek-latin/latin-700.css';
import 'maplibre-gl/dist/maplibre-gl.css';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : 'http://localhost:3000'),
  title: 'RainTrail: Where does a raindrop go?',
  description: 'Tap anywhere in India and follow a raindrop, river by river, to the sea.',
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#06303f' };

// A link to a journey starts at its place, so the picture of India must not show, not even before the
// page's own code has loaded. The same check as for a shared link in Safar.tsx.
const LINKED = `(function(){var q=new URLSearchParams(location.search),a=Number(q.get('lat')||NaN),b=Number(q.get('lng')||NaN);if(isFinite(a)&&isFinite(b)&&Math.abs(a)<80&&Math.abs(b)<=180)document.documentElement.setAttribute('data-linked','')})()`;

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: LINKED }} />
        {/* the ground and its heights come from these two: shake hands before the map asks */}
        <link rel="preconnect" href="https://tiles.maps.eox.at" crossOrigin="anonymous" />
        <link rel="preconnect" href="https://s3.amazonaws.com" crossOrigin="anonymous" />
      </head>
      <body>{children}</body>
    </html>
  );
}
