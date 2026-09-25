import path from 'node:path';
import type { NextConfig } from 'next';

const supabase = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'https://exemple.supabase.co');

/**
 * La page d'accueil reste le site vitrine statique (français et anglais) ; la
 * plateforme vit sous les autres adresses. Une seule origine : la session et
 * la langue se partagent entre les deux.
 */
const config: NextConfig = {
  transpilePackages: ['@presta/i18n', '@presta/types', '@presta/schemas', '@presta/design-tokens'],
  poweredByHeader: false,
  // Monorepo : les paquets partagés vivent hors de apps/web.
  outputFileTracingRoot: path.join(__dirname, '../../'),
  images: { remotePatterns: [{ protocol: 'https', hostname: supabase.hostname }] },
  async redirects() {
    return [
      { source: '/en.html', destination: '/en', permanent: true },
      { source: '/index.html', destination: '/', permanent: true },
    ];
  },
  async rewrites() {
    return [
      { source: '/', destination: '/vitrine.html' },
      { source: '/en', destination: '/vitrine-en.html' },
    ];
  },
  async headers() {
    const csp = [
      "default-src 'self'",
      // Next injecte ses scripts d'amorçage en ligne ; en développement seulement,
      // React a besoin d'eval pour ses outils de débogage.
      `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : ''}`,
      "style-src 'self' 'unsafe-inline'",
      `img-src 'self' data: blob: ${supabase.origin}`,
      `media-src 'self' blob: ${supabase.origin}`,
      `connect-src 'self' ${supabase.origin} wss://${supabase.host}`,
      "font-src 'self'",
      "base-uri 'none'",
      "form-action 'self'",
      "frame-ancestors 'none'",
    ].join('; ');
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Content-Security-Policy', value: csp },
        ],
      },
    ];
  },
};

export default config;
