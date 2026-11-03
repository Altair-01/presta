import { useSyncExternalStore } from 'react';
import { supabase } from './supabase';
import { creerEtatSession } from './etat-session';

// Le client et son abonnement vivent aussi longtemps que le runtime de l’application.
// Le snapshot n’est pas persisté ici : Supabase garde le stockage sécurisé existant.
const etatSession = creerEtatSession(supabase.auth);

/** Restauration unique ; tous les écrans lisent ensuite le même état synchrone. */
export function useSession() {
  return useSyncExternalStore(etatSession.suivre, etatSession.lire, etatSession.lire);
}
