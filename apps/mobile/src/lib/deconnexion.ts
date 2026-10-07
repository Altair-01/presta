import { Alert, AppState, Linking } from 'react-native';
import { createClient, FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { env } from './env';
import { secureStorage } from './secureStorage';
import { viderCacheImages } from '../../modules/sans-cache-http';
import { jetonAppareil } from './push';
import { t } from './langue';

/**
 * Déconnexion. Le jeton de notification de l'appareil est retiré tant que la
 * session est ouverte : une fois déconnecté, la règle d'accès interdirait de
 * le supprimer, et le téléphone recevrait encore les notifications du compte.
 *
 * `local` : cet appareil seulement (les autres restent connectés).
 * `global` : tous les appareils du compte.
 */
export async function seDeconnecter(portee: 'local' | 'global' = 'local') {
  const jeton = jetonAppareil();
  const { data } = await supabase.auth.getSession();
  const session = data.session;
  const retrait = jeton ? await supabase.from('appareils').delete().eq('jeton', jeton) : { error: null };
  const { error } = await supabase.auth.signOut({ scope: portee });
  // Sans réseau (ANO-033) : la session reste ouverte côté serveur et l'appareil
  // inscrit. Le téléphone oublie la session ; on finira dès que le réseau revient.
  if ((retrait.error || error) && session) {
    const attente: EnAttente = { uid: session.user.id, refresh: session.refresh_token, jeton, portee };
    await secureStorage.setItem(CLE_EN_ATTENTE, JSON.stringify(attente)).catch(() => {});
  }
  // Photos des conversations, pièces de litige et d'identité : rien ne reste.
  await viderCacheImages();
}

const CLE_EN_ATTENTE = 'presta.deconnexion.enattente';
type EnAttente = { uid: string; refresh: string; jeton: string | null; portee: 'local' | 'global' };
let enCours = false;

/**
 * Finit une déconnexion faite sans réseau : avec l'ancienne session, le jeton
 * de notification est retiré et la session fermée côté serveur. Si le serveur
 * ne la connaît plus (fermée, expirée), il n'y a plus rien à faire : un
 * appareil dont la session est fermée ne reçoit plus de notification.
 */
export async function finirDeconnexionEnAttente() {
  if (enCours) return;
  enCours = true;
  try {
    const brut = await secureStorage.getItem(CLE_EN_ATTENTE);
    if (!brut) return;
    const attente = JSON.parse(brut) as EnAttente;
    const c = createClient(env.supabaseUrl, env.supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
    const { data, error } = await c.auth.refreshSession({ refresh_token: attente.refresh });
    // Toujours hors ligne (pas de réponse du serveur) : on réessaiera.
    if (error && !(error.status && error.status >= 400 && error.status < 500)) return;
    if (data.session) {
      if (attente.jeton) await c.from('appareils').delete().eq('jeton', attente.jeton).eq('profil_id', attente.uid);
      await c.auth.signOut({ scope: attente.portee });
    }
    await secureStorage.removeItem(CLE_EN_ATTENTE);
  } catch {
    // On réessaiera au prochain retour de l'application.
  } finally {
    enCours = false;
  }
}

/** Branchée une fois au démarrage : au lancement, puis à chaque retour au premier plan. */
export function installerFinDeconnexion() {
  void finirDeconnexionEnAttente();
  AppState.addEventListener('change', (etat) => {
    if (etat === 'active') void finirDeconnexionEnAttente();
  });
}

/** Confirmation avant de déconnecter tous les appareils. */
export function proposerDeconnexionGlobale() {
  Alert.alert(
    t('Déconnecter tous les appareils ?'),
    t('Votre compte sera fermé sur ce téléphone et sur tous les autres. Il faudra vous reconnecter partout.'),
    [
      { text: t('Annuler'), style: 'cancel' },
      { text: t('Tout déconnecter'), style: 'destructive', onPress: () => void seDeconnecter('global') },
    ],
  );
}

/**
 * Suppression du compte, par la fonction serveur `supprimer-compte`. Sans
 * historique de réservation, tout est effacé ; avec, le compte est anonymisé
 * et l'autre partie garde ses réservations. Une réservation en cours bloque.
 * Renvoie un message d'erreur, ou null si le compte n'existe plus.
 */
export async function supprimerCompte(): Promise<string | null> {
  const { error } = await supabase.functions.invoke('supprimer-compte', { method: 'POST' });
  if (error) {
    const statut = error instanceof FunctionsHttpError ? (error.context as Response).status : 0;
    if (statut === 409) {
      return t('Une réservation est en cours. Annulez-la ou attendez qu’elle soit passée, puis réessayez.');
    }
    return t('Suppression impossible pour le moment. Vérifiez votre connexion et réessayez.');
  }
  // La session n'existe plus côté serveur : on l'efface de ce téléphone.
  await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
  await viderCacheImages();
  return null;
}

/** Double confirmation : l'effacement est définitif. */
export function proposerSuppressionCompte(apres: () => void) {
  Alert.alert(
    t('Supprimer votre compte ?'),
    t('Vos coordonnées, votre fiche, vos photos et vos favoris seront effacés. Les réservations passées restent visibles par l’autre partie, sous « Compte supprimé ». C’est définitif.'),
    [
      { text: t('Annuler'), style: 'cancel' },
      {
        text: t('Supprimer'),
        style: 'destructive',
        onPress: async () => {
          const erreur = await supprimerCompte();
          if (erreur) return Alert.alert(t('Compte non supprimé'), erreur);
          Alert.alert(t('Compte supprimé'), t('Votre compte a été supprimé. Merci d’avoir utilisé Presta Konnect.'));
          apres();
        },
      },
    ],
  );
}

/**
 * Permission refusée (appareil photo, photothèque) : on explique et on propose
 * les réglages, plutôt que de ne rien faire.
 */
export function permissionRefusee(quoi: 'photos' | 'appareil') {
  Alert.alert(
    quoi === 'photos' ? t('Accès aux photos refusé') : t('Accès à l’appareil photo refusé'),
    quoi === 'photos'
      ? t('Autorisez Presta Konnect à accéder à vos photos dans les réglages du téléphone pour en joindre une.')
      : t('Autorisez Presta Konnect à utiliser l’appareil photo dans les réglages du téléphone, ou choisissez une photo dans la galerie.'),
    [
      { text: t('Annuler'), style: 'cancel' },
      { text: t('Ouvrir les réglages'), onPress: () => void Linking.openSettings() },
    ],
  );
}
