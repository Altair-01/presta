import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase';
import { useSession } from './useSession';
import { t } from './langue';

/** `emails_reservations` : les e-mails de demande, de confirmation et de rappel (13/10/2026). */
export type CategorieNotification = 'messages' | 'demandes' | 'reservations' | 'litiges' | 'emails_reservations';
export type PreferencesNotifications = Record<CategorieNotification, boolean>;

/** Sans réglage enregistré, tout est reçu. */
const PAR_DEFAUT: PreferencesNotifications = { messages: true, demandes: true, reservations: true, litiges: true, emails_reservations: true };

/**
 * Ce que la personne veut recevoir sur son téléphone, par catégorie. Le
 * serveur s'y tient à l'envoi ; toutes les notifications restent de toute
 * façon consultables dans l'écran Notifications.
 */
export function usePreferencesNotifications() {
  const { session } = useSession();
  const uid = session?.user.id;
  const [preferences, setPreferences] = useState<PreferencesNotifications | null>(null);

  useEffect(() => {
    if (!uid) return;
    supabase
      .from('preferences_notifications')
      .select('messages, demandes, reservations, litiges, emails_reservations')
      .eq('profil_id', uid)
      .maybeSingle()
      .then(({ data }) => setPreferences(data ?? PAR_DEFAUT));
  }, [uid]);

  /** Change une catégorie tout de suite à l'écran ; revient en arrière si l'envoi échoue. */
  const changer = useCallback(
    async (categorie: CategorieNotification, valeur: boolean): Promise<string | null> => {
      if (!uid || !preferences) return null;
      const avant = preferences;
      const apres = { ...preferences, [categorie]: valeur };
      setPreferences(apres);
      const { error } = await supabase
        .from('preferences_notifications')
        .upsert({ profil_id: uid, ...apres }, { onConflict: 'profil_id' });
      if (!error) return null;
      setPreferences(avant);
      return t('Réglage non enregistré. Vérifiez votre connexion, puis réessayez.');
    },
    [uid, preferences],
  );

  return { preferences, changer };
}
