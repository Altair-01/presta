import { useEffect } from 'react';
import * as Linking from 'expo-linking';
import { supabase } from './supabase';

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
 * l'utilisateur choisir son mot de passe. Les liens d'un autre type sont
 * ignorés : l'application n'ouvre jamais une session sur simple lien.
 */
export function useLienRecuperation(onRecuperation: () => void) {
  useEffect(() => {
    let vivant = true;

    async function traiter(url: string | null) {
      if (!url || !vivant) return;
      const t = jetons(url);
      if (!t || t.type !== 'recovery') return;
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
