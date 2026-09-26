import 'react-native-url-polyfill/auto';
import { AppState } from 'react-native';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '@presta/types';
import { env } from './env';
import { secureStorage } from './secureStorage';

/**
 * Client Supabase unique de l'application.
 * - Session persistée dans l'enclave sécurisée (Keychain/Keystore), pas en clair.
 * - Rafraîchissement automatique des tokens quand l'app est au premier plan.
 * - detectSessionInUrl désactivé (inutile et risqué en mobile natif).
 * - flux PKCE : un lien reçu par e-mail ne s'échange que sur l'appareil qui
 *   l'a demandé (voir lienRecuperation.ts).
 * - typé sur le schéma généré, pour que les requêtes suivent la base.
 */
export const supabase = createClient<Database>(env.supabaseUrl, env.supabaseAnonKey, {
  auth: {
    storage: secureStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    flowType: 'pkce',
  },
});

// Rafraîchit la session tant que l'app est active, la met en pause sinon.
AppState.addEventListener('change', (state) => {
  if (state === 'active') {
    supabase.auth.startAutoRefresh();
  } else {
    supabase.auth.stopAutoRefresh();
  }
});
