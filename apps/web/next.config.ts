import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { NextConfig } from 'next';

/**
 * Empreintes des blocs <style> des pages statiques, calculées à la
 * compilation : la politique n'autorise que ces styles-là, et suit le fichier
 * quand il change.
 */
function empreintesStyles(...fichiers: string[]) {
  const empreintes = new Set<string>();
  for (const f of fichiers) {
    const html = readFileSync(path.join(__dirname, 'public', f), 'utf8');
    for (const [, css] of html.matchAll(/<style>([\s\S]*?)<\/style>/g)) {
      empreintes.add(`'sha256-${createHash('sha256').update(css).digest('base64')}'`);
    }
  }
  return [...empreintes].join(' ');
}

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
      // L'ancien écran d'équipe est devenu l'espace administrateur.
      { source: '/equipe/verifications', destination: '/admin/prestataires?verification=soumise&tri=soumission', permanent: true },
      { source: '/equipe/verifications/:id', destination: '/admin/prestataires/:id?onglet=documents', permanent: true },
    ];
  },
  async rewrites() {
    return [
      { source: '/', destination: '/vitrine.html' },
      { source: '/en', destination: '/vitrine-en.html' },
    ];
  },
  async headers() {
    // Pages de la plateforme : la politique de sécurité (avec nonce) vient du
    // proxy, à chaque requête. Ici : les en-têtes communs, et la politique des
    // pages statiques du site vitrine, qui n'ont aucun script en ligne.
    const vitrine = [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      `style-src-elem 'self' ${empreintesStyles('vitrine.html', 'vitrine-en.html', 'confirme.html')}`,
      "style-src-attr 'unsafe-inline'",
      "img-src 'self' data:",
      "base-uri 'none'",
      "form-action 'none'",
      "frame-ancestors 'none'",
    ].join('; ');
    const communs = [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
      { key: 'Permissions-Policy', value: 'geolocation=(), microphone=(), camera=(self), payment=()' },
    ];
    return [
      { source: '/(.*)', headers: communs },
      ...['/', '/en', '/vitrine.html', '/vitrine-en.html', '/confirme.html'].map((source) => ({
        source,
        headers: [{ key: 'Content-Security-Policy', value: vitrine }],
      })),
    ];
  },
};

export default config;
