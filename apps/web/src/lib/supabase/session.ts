'use client';
import type { User } from '@supabase/supabase-js';
import { creerMemoireSession } from './memoire-session';
import { viderBrouillons } from '../client/brouillons-fil';

/**
 * Session du navigateur, sans le client Supabase : la mise en page commune (surveillance de
 * l'inactivité) s'en sert sur toutes les pages, et le client complet, avec son temps réel, n'est
 * chargé que là où une page lit la base (PERF-01, audit du 16/10/2026). La session est dans des
 * cookies HttpOnly, hors de portée des scripts : on demande le jeton d'accès courant à
 * `/api/session` et on le garde en mémoire jusqu'à une minute de son expiration.
 */
export type SessionNavigateur = { user: User; jeton: string; expire: number } | null;

const abonnes = new Set<(s: SessionNavigateur) => void>();
let compteNotifie: string | undefined;

async function lire(): Promise<SessionNavigateur> {
  const r = await fetch('/api/session', { cache: 'no-store', credentials: 'same-origin' });
  if (!r.ok) return null;
  const d = (await r.json()) as { user: User | null; jeton?: string; expire?: number };
  return d.user && d.jeton ? { user: d.user, jeton: d.jeton, expire: d.expire ?? 0 } : null;
}

function notifier(s: SessionNavigateur) {
  if (!s || (compteNotifie && compteNotifie !== s.user.id)) viderBrouillons();
  compteNotifie = s?.user.id;
  abonnes.forEach((f) => f(s));
}

const memoire = creerMemoireSession<NonNullable<SessionNavigateur>>({
  lire,
  valide: (s) => s === null || s.expire - Date.now() / 1000 > 60,
  identifiant: (s) => s?.user.id,
  notifier,
});

/** La session courante, relue quand le jeton approche de son expiration. */
export function sessionNavigateur(): Promise<SessionNavigateur> {
  return memoire.courante();
}

/** Les autres onglets apprennent une connexion ou une déconnexion. */
const canal = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('presta-session');
if (canal) {
  canal.onmessage = () => {
    viderBrouillons();
    memoire.invalider();
    void sessionNavigateur().then(notifier);
  };
}

/** À appeler après une connexion, une déconnexion ou une suppression de compte. */
export async function sessionChangee() {
  viderBrouillons();
  memoire.invalider();
  canal?.postMessage('session');
  notifier(await sessionNavigateur());
}

export function ecouterSession(f: (s: SessionNavigateur) => void) {
  abonnes.add(f);
  return () => {
    abonnes.delete(f);
  };
}
