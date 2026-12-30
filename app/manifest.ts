import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'RainTrail',
    short_name: 'RainTrail',
    description: 'Tap anywhere in India and follow a raindrop, river by river, to the sea.',
    start_url: '/',
    display: 'standalone',
    background_color: '#06303f',
    theme_color: '#06303f',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
