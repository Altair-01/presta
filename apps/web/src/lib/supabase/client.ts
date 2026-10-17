'use client';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { sessionNavigateur } from './session';
import type { Database } from '@presta/types';

export { ecouterSession, sessionChangee, sessionNavigateur, type SessionNavigateur } from './session';

let client: SupabaseClient<Database> | null = null;

/**
 * Client du navigateur. La session est dans des cookies HttpOnly, hors de
 * portée des scripts : ce client ne gère aucune session, il demande le jeton
 * d'accès courant à `/api/session` et le garde en mémoire jusqu'à une minute
 * de son expiration. Connexion, déconnexion et mot de passe passent par des
 * actions serveur (app/actions/compte.ts).
 */
export function supabaseNavigateur() {
  client ??= createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    accessToken: async () => (await sessionNavigateur())?.jeton ?? null,
  });
  return client;
}

/**
 * Client jetable pour la seule connexion et l'inscription : l'appel part du
 * navigateur (limites de débit par visiteur, pas par serveur), la session
 * obtenue est aussitôt remise au serveur, qui la range en cookies HttpOnly.
 * Rien n'est conservé ici.
 */
export function clientIdentification() {
  return createClient<Database>(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, flowType: 'pkce' },
  });
}
