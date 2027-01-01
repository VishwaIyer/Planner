import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // The Roadmaps page became part of Tasks.
  redirects: async () => [{ source: '/roadmaps', destination: '/tasks', permanent: false }],
  headers: async () => [
    {
      source: '/(.*)',
      headers: [
        { key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' },
      ],
    },
  ],
};

export default nextConfig;
