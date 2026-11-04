import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { NextConfig } from 'next';
import { validerRecette } from '../../config/recette.ts';

if (process.env.PRESTA_ENV === 'recette') {
  validerRecette({ ...process.env,
    SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  });
  if (process.env.INDEXATION === 'ouverte') throw new Error('La recette ne doit pas être indexée.');
}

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
 * Tout le site est la plateforme, accueil compris (un seul en-tête, une seule
 * source de textes, deux langues). Seule la page de confirmation d'e-mail
 * reste un fichier statique.
 */
const config: NextConfig = {
  // Les arguments d'ouvrirSession contiennent des jetons : aucun journal d'appel en développement.
  logging: { serverFunctions: false },
  ...(process.env.PRESTA_ENV === 'recette' ? {
    env: { NEXT_PUBLIC_TURNSTILE_SITE_KEY: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? '1x00000000000000000000BB' },
  } : {}),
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
  async headers() {
    // Pages de la plateforme : la politique de sécurité (avec nonce) vient du
    // proxy, à chaque requête. Ici : les en-têtes communs, et la politique de
    // la page statique de confirmation, qui n'a aucun script en ligne.
    const statique = [
      "default-src 'self'",
      "script-src 'self'",
      "style-src 'self' 'unsafe-inline'",
      `style-src-elem 'self' ${empreintesStyles('confirme.html')}`,
      "style-src-attr 'unsafe-inline'",
      "img-src 'self' data:",
      "base-uri 'none'",
      "form-action 'none'",
      "frame-ancestors 'none'",
    ].join('; ');
    const communs = [
      ...(process.env.PRESTA_ENV === 'recette'
        ? [{ key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' }]
        : []),
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      { key: 'X-Frame-Options', value: 'DENY' },
      { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
      { key: 'Permissions-Policy', value: 'geolocation=(), microphone=(), camera=(self), payment=()' },
    ];
    return [
      { source: '/(.*)', headers: communs },
      { source: '/confirme.html', headers: [{ key: 'Content-Security-Policy', value: statique }] },
    ];
  },
};

export default config;
