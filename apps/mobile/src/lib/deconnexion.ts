import { Alert, Linking } from 'react-native';
import { FunctionsHttpError } from '@supabase/supabase-js';
import { supabase } from './supabase';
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
  if (jeton) await supabase.from('appareils').delete().eq('jeton', jeton);
  await supabase.auth.signOut({ scope: portee });
  // Photos des conversations, pièces de litige et d'identité : rien ne reste.
  await viderCacheImages();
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
