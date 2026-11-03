#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

/** Migration de l'hébergement : conserver la cible et les protections existantes. */
export function environnementNetlifyProduction(source) {
  const env = { ...source };
  const ref = 'cvqzuwkmphngmutdpule';
  if (env.PRESTA_ENV !== 'production' || env.PRESTA_RECETTE_REF) {
    throw new Error('Le projet Netlify doit être explicitement celui de production.');
  }
  if (env.NEXT_PUBLIC_SUPABASE_URL !== `https://${ref}.supabase.co` || env.NEXT_PUBLIC_SITE_URL !== 'https://prestakonnect.com') {
    throw new Error('La base et le domaine de production doivent être conservés.');
  }
  const clesPrivees = Object.entries(env).some(([k, v]) => /SERVICE_ROLE|SUPABASE_SECRET_KEY/i.test(k) && v);
  let charge;
  try { charge = JSON.parse(Buffer.from((env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '').split('.')[1], 'base64url')); } catch { /* Refus ci-dessous. */ }
  if (clesPrivees || charge?.role !== 'anon' || charge?.ref !== ref) {
    throw new Error('Seule la clé publique anon du projet attendu est admise.');
  }
  if (env.INDEXATION !== 'ouverte' || env.MESURE_AUDIENCE === 'active' || env.CONSTRUCTION === 'active') {
    throw new Error('Conserver les réglages du site actuellement publié.');
  }
  if (env.NEXT_PUBLIC_TURNSTILE_SITE_KEY && env.NEXT_PUBLIC_TURNSTILE_SITE_KEY !== '0x4AAAAAAFOUSmTH_44HrpIw') {
    throw new Error('La clé CAPTCHA de production doit être conservée.');
  }
  return { ...env, NEXT_TELEMETRY_DISABLED: '1' };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const env = environnementNetlifyProduction(process.env);
  const resultat = spawnSync('pnpm', ['--filter', '@presta/web', 'build', '--webpack'], { env, stdio: 'inherit' });
  if (resultat.error) throw resultat.error;
  process.exit(resultat.status ?? 1);
}
