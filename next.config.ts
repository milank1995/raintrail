import type { NextConfig } from 'next';

const config: NextConfig = {
  reactStrictMode: true,
  outputFileTracingIncludes: { '/api/safar': ['./data/**', './public/towns.json'] },
  async headers() {
    return [{ source: '/ground/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=2592000, stale-while-revalidate=31536000' }] },
      { source: '/tiles/:path*', headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }] }];
  },
};
export default config;
