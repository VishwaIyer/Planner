import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // The desktop icon builds into its own folder, so development never disturbs the planner in use.
  ...(process.env.PLANNER_DIST && {
    distDir: process.env.PLANNER_DIST,
    typescript: { tsconfigPath: 'tsconfig.app.json' },
  }),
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
