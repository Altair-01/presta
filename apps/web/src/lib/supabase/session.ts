'use client';
import type { User } from '@supabase/supabase-js';

/**
 * Session du navigateur, sans le client Supabase : la mise en page commune (surveillance de
 * l'inactivité) s'en sert sur toutes les pages, et le client complet, avec son temps réel, n'est
 * chargé que là où une page lit la base (PERF-01, audit du 16/10/2026). La session est dans des
 * cookies HttpOnly, hors de portée des scripts : on demande le jeton d'accès courant à
 * `/api/session` et on le garde en mémoire jusqu'à une minute de son expiration.
 */
export type SessionNavigateur = { user: User; jeton: string; expire: number } | null;

/** `undefined` : pas encore lue. */
let memoire: SessionNavigateur | undefined;
let lecture: Promise<SessionNavigateur> | null = null;
const abonnes = new Set<(s: SessionNavigateur) => void>();

async function lire(): Promise<SessionNavigateur> {
  const r = await fetch('/api/session', { cache: 'no-store', credentials: 'same-origin' });
  if (!r.ok) return null;
  const d = (await r.json()) as { user: User | null; jeton?: string; expire?: number };
  return d.user && d.jeton ? { user: d.user, jeton: d.jeton, expire: d.expire ?? 0 } : null;
}

function notifier(s: SessionNavigateur) {
  abonnes.forEach((f) => f(s));
}

/** La session courante, relue quand le jeton approche de son expiration. */
export function sessionNavigateur(): Promise<SessionNavigateur> {
  if (memoire !== undefined && (memoire === null || memoire.expire - Date.now() / 1000 > 60)) {
    return Promise.resolve(memoire);
  }
  lecture ??= lire()
    .then((s) => {
      const avant = memoire;
      memoire = s;
      if (avant !== undefined && avant?.user.id !== s?.user.id) notifier(s);
      return s;
    })
    .catch(() => memoire ?? null)
    .finally(() => {
      lecture = null;
    });
  return lecture;
}

/** Les autres onglets apprennent une connexion ou une déconnexion. */
const canal = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('presta-session');
if (canal) {
  canal.onmessage = () => {
    memoire = undefined;
    void sessionNavigateur().then(notifier);
  };
}

/** À appeler après une connexion, une déconnexion ou une suppression de compte. */
export async function sessionChangee() {
  memoire = undefined;
  canal?.postMessage('session');
  notifier(await sessionNavigateur());
}

export function ecouterSession(f: (s: SessionNavigateur) => void) {
  abonnes.add(f);
  return () => {
    abonnes.delete(f);
  };
}
