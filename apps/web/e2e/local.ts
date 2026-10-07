import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { createClient } from '@supabase/supabase-js';

/** Variables de la base locale ; refuse tout autre hôte que 127.0.0.1. */
export function baseLocale() {
  const env = Object.fromEntries(
    execSync('supabase status -o env', { cwd: join(__dirname, '../../..'), encoding: 'utf8' })
      .split('\n')
      .filter((l) => /^[A-Z_]+=/.test(l))
      .map((l) => {
        const i = l.indexOf('=');
        return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, '')];
      }),
  );
  if (!String(env.API_URL).startsWith('http://127.0.0.1')) throw new Error('Tests de bout en bout : base locale uniquement');
  return { url: env.API_URL as string, anon: env.ANON_KEY as string, service: env.SERVICE_ROLE_KEY as string };
}

export function service() {
  const b = baseLocale();
  return createClient(b.url, b.service, { auth: { persistSession: false } });
}

const FICHIER = join(__dirname, '.donnees.json');

export type Donnees = {
  suffixe: string;
  comptes: Record<'super' | 'admin' | 'ops' | 'client' | 'presta' | 'presta2', { id: string; email: string; motDePasse: string; totp?: string }>;
  fiche: string;
  nomFiche: string;
  fiche2: string;
  nomFiche2: string;
  reservation: string;
  reservationLitige: string;
  /** Prestation de la seconde fiche, tirée du modèle « Coiffeuse » (questions, option). */
  prestationModele: string;
};

export const ecrire = (d: Donnees) => writeFileSync(FICHIER, JSON.stringify(d));
export const lire = (): Donnees => JSON.parse(readFileSync(FICHIER, 'utf8'));
export const effacer = () => existsSync(FICHIER) && rmSync(FICHIER);
