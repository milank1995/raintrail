import type { Metadata, Viewport } from 'next';
import '@fontsource/rozha-one/latin-400.css';
import '@fontsource/mukta/latin-400.css';
import '@fontsource/mukta/latin-600.css';
import 'maplibre-gl/dist/maplibre-gl.css';
import './globals.css';

export const metadata: Metadata = {
  title: 'Nadi Safar',
  description: 'India mein kahin bhi boond girao aur 3D mein dekho ki wo kis nadi se hokar samudra tak jaati hai.',
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#06303f' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="hi-Latn"><body>{children}</body></html>;
}
