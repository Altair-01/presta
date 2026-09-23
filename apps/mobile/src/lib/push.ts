import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { supabase } from './supabase';
import { useSession } from './useSession';

/** Une notification reçue application ouverte s'affiche quand même. */
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export type DestinationPush = { type?: string; reservation_id?: string };

/**
 * Identifiant du projet EAS, exigé par Expo pour délivrer un jeton. Tant que
 * le projet n'est pas créé (voir la tâche EAS Build), l'enregistrement est
 * simplement ignoré : l'application fonctionne, les notifications restent
 * consultables dans l'écran Notifications.
 */
function projetEas(): string | undefined {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined;
  return extra?.eas?.projectId ?? Constants.easConfig?.projectId;
}

async function obtenirJeton(): Promise<string | null> {
  // Un simulateur ne reçoit pas de notification distante : inutile d'insister.
  if (!Device.isDevice) return null;
  const projectId = projetEas();
  if (!projectId) return null;

  const existante = await Notifications.getPermissionsAsync();
  const accordee =
    existante.granted || (await Notifications.requestPermissionsAsync()).granted;
  if (!accordee) return null;

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Presta Konnect',
      importance: Notifications.AndroidImportance.DEFAULT,
    });
  }

  try {
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    return data;
  } catch {
    return null;
  }
}

/**
 * Enregistre l'appareil pour les notifications push, et ouvre le bon écran
 * quand on touche une notification. Le jeton appartient à son propriétaire :
 * il est effacé à la déconnexion.
 */
export function usePush(ouvrir: (destination: DestinationPush) => void) {
  const { session } = useSession();
  const uid = session?.user.id;
  const jetonEnregistre = useRef<string | null>(null);
  const ouvrirRef = useRef(ouvrir);
  ouvrirRef.current = ouvrir;

  useEffect(() => {
    let vivant = true;
    if (!uid) return;

    obtenirJeton().then(async (jeton) => {
      if (!jeton || !vivant) return;
      jetonEnregistre.current = jeton;
      await supabase
        .from('appareils')
        .upsert(
          { jeton, profil_id: uid, plateforme: Platform.OS === 'android' ? 'android' : 'ios' },
          { onConflict: 'jeton' },
        );
    });

    return () => {
      vivant = false;
    };
  }, [uid]);

  // Déconnexion : l'appareil ne doit plus recevoir les notifications du compte.
  useEffect(() => {
    if (uid || !jetonEnregistre.current) return;
    const jeton = jetonEnregistre.current;
    jetonEnregistre.current = null;
    supabase.from('appareils').delete().eq('jeton', jeton);
  }, [uid]);

  useEffect(() => {
    const touchee = Notifications.addNotificationResponseReceivedListener((reponse) => {
      const donnees = reponse.notification.request.content.data as DestinationPush;
      ouvrirRef.current(donnees ?? {});
    });

    // Application lancée depuis une notification : même traitement.
    Notifications.getLastNotificationResponseAsync().then((reponse) => {
      if (reponse) ouvrirRef.current((reponse.notification.request.content.data ?? {}) as DestinationPush);
    });

    return () => touchee.remove();
  }, []);
}
