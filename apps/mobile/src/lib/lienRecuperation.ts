import { useCallback, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Linking from 'expo-linking';
import { supabase } from './supabase';

const CLE_DEMANDE = 'presta.recuperation.demandee';
/** Au-delà, un lien de récupération n'est plus considéré comme sollicité. */
const VALIDITE_MS = 30 * 60 * 1000;

/** À appeler quand l'utilisateur demande lui-même un lien de réinitialisation. */
export function marquerRecuperationDemandee() {
  return AsyncStorage.setItem(CLE_DEMANDE, String(Date.now())).catch(() => {});
}

/** Le lien a-t-il été sollicité depuis cet appareil, et récemment ? */
async function recuperationAttendue(): Promise<boolean> {
  try {
    const depuis = Number((await AsyncStorage.getItem(CLE_DEMANDE)) ?? 0);
    return depuis > 0 && Date.now() - depuis < VALIDITE_MS;
  } catch {
    return false;
  }
}

/**
 * Supabase renvoie les jetons dans le fragment de l'URL (#access_token=…),
 * que expo-linking ne décode pas : on le lit à la main.
 */
function jetons(url: string): { access_token: string; refresh_token: string; type: string } | null {
  const fragment = url.split('#')[1];
  if (!fragment) return null;
  const params = new URLSearchParams(fragment);
  const access_token = params.get('access_token');
  const refresh_token = params.get('refresh_token');
  if (!access_token || !refresh_token) return null;
  return { access_token, refresh_token, type: params.get('type') ?? '' };
}

/**
 * Ouvre la session portée par un lien de réinitialisation, puis laisse
 * l'utilisateur choisir son mot de passe.
 *
 * Deux conditions, jamais une seule : le lien doit être de type `recovery`,
 * et l'application doit avoir demandé une réinitialisation depuis cet appareil
 * dans la demi-heure. Sans quoi un lien reçu par message suffirait à connecter
 * la personne au compte de son expéditeur, qui lirait ensuite tout ce qu'elle
 * y dépose (fixation de session).
 */
export function useLienRecuperation(onRecuperation: () => void) {
  useEffect(() => {
    let vivant = true;

    async function traiter(url: string | null) {
      if (!url || !vivant) return;
      const t = jetons(url);
      if (!t || t.type !== 'recovery') return;
      if (!(await recuperationAttendue())) return;
      await AsyncStorage.removeItem(CLE_DEMANDE).catch(() => {});
      const { error } = await supabase.auth.setSession({
        access_token: t.access_token,
        refresh_token: t.refresh_token,
      });
      if (!error && vivant) onRecuperation();
    }

    Linking.getInitialURL().then(traiter);
    const abonnement = Linking.addEventListener('url', ({ url }) => traiter(url));

    return () => {
      vivant = false;
      abonnement.remove();
    };
  }, [onRecuperation]);
}
