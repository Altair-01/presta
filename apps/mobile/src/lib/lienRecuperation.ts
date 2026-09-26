import { useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Linking from 'expo-linking';
import { supabase } from './supabase';

/** Ancienne trace des versions en flux implicite : nettoyée au passage. */
const ANCIENNE_CLE = 'presta.recuperation.demandee';

/** Le code d'échange d'un lien de réinitialisation (`…?code=`). */
function code(url: string): string | null {
  const requete = url.split('#')[0].split('?')[1];
  if (!requete) return null;
  return new URLSearchParams(requete).get('code');
}

/**
 * Ouvre la session portée par un lien de réinitialisation, puis laisse
 * l'utilisateur choisir son mot de passe.
 *
 * Flux PKCE : la demande a laissé un vérificateur secret dans le trousseau de
 * CE téléphone, et le lien ne porte qu'un code, inutilisable sans lui. Un
 * lien reçu par message, transféré ou intercepté, n'ouvre donc aucune session
 * — il ne peut plus connecter quelqu'un au compte de son expéditeur (fixation
 * de session). Seul un échange de type « recovery » mène au nouveau mot de
 * passe.
 */
export function useLienRecuperation(onRecuperation: () => void) {
  useEffect(() => {
    let vivant = true;
    AsyncStorage.removeItem(ANCIENNE_CLE).catch(() => {});

    async function traiter(url: string | null) {
      if (!url || !vivant) return;
      const c = code(url);
      if (!c) return;
      const { data, error } = await supabase.auth.exchangeCodeForSession(c);
      // Renvoyé par auth-js (vérificateur marqué « recovery »), absent de ses types.
      const type = (data as { redirectType?: string | null }).redirectType;
      if (!error && type === 'recovery' && vivant) onRecuperation();
    }

    Linking.getInitialURL().then(traiter);
    const abonnement = Linking.addEventListener('url', ({ url }) => traiter(url));

    return () => {
      vivant = false;
      abonnement.remove();
    };
  }, [onRecuperation]);
}
