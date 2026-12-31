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

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        {/* the ground and its heights come from these two: shake hands before the map asks */}
        <link rel="preconnect" href="https://tiles.maps.eox.at" crossOrigin="anonymous" />
        <link rel="preconnect" href="https://s3.amazonaws.com" crossOrigin="anonymous" />
      </head>
      <body>{children}</body>
    </html>
  );
}
