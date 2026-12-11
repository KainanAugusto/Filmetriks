import type { NextConfig } from 'next';
import path from 'node:path';
import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin();

const nextConfig: NextConfig = {
  reactStrictMode: true,
  output: 'standalone',
  outputFileTracingRoot: path.join(process.cwd(), '../..'),
  basePath: process.env.NEXT_PUBLIC_BASE_PATH ?? '',

  // Next 16 writes its own AGENTS.md and CLAUDE.md into apps/web on dev
  // start. Agent instructions are kept out of version control; the
  // docs/ are the source of truth.
  agentRules: false,

  // `shared` is compiled by its own tsc build, but transpiling it here keeps
  // dev fast without needing a watch build running alongside.
  transpilePackages: ['shared'],

  images: {
    /**
     * The one exception to "the frontend never calls TMDB"
     * (docs/01-ARQUITETURA.md): image.tmdb.org is a public CDN with no
     * credential. Proxying images through the backend would burn server
     * bandwidth for nothing.
     */
    remotePatterns: [
      { protocol: 'https', hostname: 'image.tmdb.org', pathname: '/t/p/**' },
      // Trailer thumbnails for the click-to-play facade — YouTube, not TMDB.
      { protocol: 'https', hostname: 'i.ytimg.com', pathname: '/vi/**' },
    ],
  },
};

export default withNextIntl(nextConfig);
