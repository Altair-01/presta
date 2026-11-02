#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { validerRecette } from '../config/recette.ts';

/** Une compilation de ce projet Netlify ne peut servir que la recette fictive. */
export function environnementNetlifyRecette(source) {
  const env = { ...source };
  if (env.PRESTA_ENV !== 'recette' || env.PRESTA_RECETTE_REF !== 'unhsiqsbhwavehqlsbgg') {
    throw new Error('Le projet Netlify est réservé à la recette identifiée.');
  }
  validerRecette(env);
  if (env.INDEXATION === 'ouverte' || env.MESURE_AUDIENCE === 'active') {
    throw new Error('Indexation et mesure d’audience interdites sur la recette.');
  }
  const url = new URL(env.DEPLOY_PRIME_URL || env.URL || env.NEXT_PUBLIC_SITE_URL || '');
  // L'API des comptes historiques peut encore fournir l'adresse Netlify en HTTP.
  if (url.protocol === 'http:' && url.hostname.endsWith('.netlify.app')) url.protocol = 'https:';
  const netlify = url.protocol === 'https:' && url.hostname.endsWith('.netlify.app');
  const local = url.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(url.hostname);
  if ((!netlify && !local) || url.username || url.password || url.search || url.hash || !['', '/'].includes(url.pathname)) {
    throw new Error(`L’adresse de la recette doit être locale ou appartenir au déploiement Netlify (${url.protocol}//${url.hostname}).`);
  }
  return {
    ...env,
    NEXT_PUBLIC_SITE_URL: url.origin,
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: '1x00000000000000000000AA',
    INDEXATION: 'fermee',
    MESURE_AUDIENCE: '',
    CONSTRUCTION: '',
    NEXT_TELEMETRY_DISABLED: '1',
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const env = environnementNetlifyRecette(process.env);
  const resultat = spawnSync('pnpm', ['--filter', '@presta/web', 'build', '--webpack'], { env, stdio: 'inherit' });
  if (resultat.error) throw resultat.error;
  process.exit(resultat.status ?? 1);
}
