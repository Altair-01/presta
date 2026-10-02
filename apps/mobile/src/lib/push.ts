import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Device from 'expo-device';
import type * as NotificationsModule from 'expo-notifications';
import { supabase } from './supabase';
import { useSession } from './useSession';

export type DestinationPush = { type?: string; reservation_id?: string; conversation_id?: string };

/**
 * Expo Go sur Android a retiré les notifications distantes au SDK 53, et ne se
 * contente pas de les ignorer : le module lève une erreur dès son chargement,
 * ce qui fait tomber l'application au démarrage. Le simple `import` suffit à
 * déclencher la panne — d'où le chargement paresseux plus bas.
 *
 * Cela ne concerne que le test dans Expo Go : une vraie build embarque le
 * module natif et reprend le chemin normal. En attendant, les notifications
 * restent consultables dans l'écran Notifications.
 */
const NOTIFICATIONS_INDISPONIBLES =
  Platform.OS === 'android' &&
  Constants.executionEnvironment === ExecutionEnvironment.StoreClient;

let module: typeof NotificationsModule | null = null;

/** Le module, ou null là où il ne peut pas être chargé. */
function notifications(): typeof NotificationsModule | null {
  if (NOTIFICATIONS_INDISPONIBLES) return null;
  if (!module) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    module = require('expo-notifications') as typeof NotificationsModule;
    /** Une notification reçue application ouverte s'affiche quand même. */
    module.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
  }
  return module;
}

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
  const Notifications = notifications();
  if (!Notifications) return null;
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
      // Téléphone verrouillé : la notification s'affiche, pas l'extrait du
      // message (audit du 01/10/2026, ANO-032). Réglage pris à la création du
      // canal : les installations existantes gardent le leur.
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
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
// Jeton de notification de cet appareil, tant qu'un compte y est connecté.
let jetonCourant: string | null = null;

/** Le jeton enregistré pour cet appareil, pour le retirer avant la déconnexion. */
export function jetonAppareil(): string | null {
  return jetonCourant;
}

/**
 * Où en sont les notifications sur ce téléphone : autorisées, refusées dans
 * les réglages du téléphone, encore jamais demandées — ou indisponibles
 * (simulateur, Expo Go, ou build sans projet EAS : le jeton ne s'obtient pas).
 */
export type EtatTelephone = 'autorisees' | 'refusees' | 'a_demander' | 'indisponibles';

export async function etatNotificationsTelephone(): Promise<EtatTelephone> {
  const Notifications = notifications();
  if (!Notifications || !Device.isDevice || !projetEas()) return 'indisponibles';
  const { granted, canAskAgain } = await Notifications.getPermissionsAsync();
  if (granted) return 'autorisees';
  return canAskAgain ? 'a_demander' : 'refusees';
}

/** Demande l'autorisation, enregistre l'appareil s'il l'obtient, et renvoie le nouvel état. */
export async function autoriserNotifications(uid: string): Promise<EtatTelephone> {
  const jeton = await obtenirJeton();
  if (jeton) {
    jetonCourant = jeton;
    await supabase
      .from('appareils')
      .upsert({ jeton, profil_id: uid, plateforme: Platform.OS === 'android' ? 'android' : 'ios' }, { onConflict: 'jeton' });
  }
  return etatNotificationsTelephone();
}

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
      jetonCourant = jeton;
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
    jetonCourant = null;
    // Filet : normalement déjà retiré par seDeconnecter(), avant la fin de session.
    supabase.from('appareils').delete().eq('jeton', jeton);
  }, [uid]);

  useEffect(() => {
    const Notifications = notifications();
    if (!Notifications) return;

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
