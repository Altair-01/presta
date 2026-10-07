import { Platform } from 'react-native';
import Constants from 'expo-constants';
import { supabase } from './supabase';

/**
 * Remontée des erreurs de l'application (ANO-014) vers la base
 * (`signaler_erreur`), où la page Supervision de l'administration les
 * regroupe et la tâche « supervision » alerte l'équipe. Le serveur masque
 * e-mails, numéros, identifiants et jetons ; ici, dix au plus par lancement,
 * et jamais deux fois la même.
 */
const deja = new Set<string>();
let envoyees = 0;

export function remonterErreur(erreur: unknown, ecran?: string) {
  try {
    const e = erreur instanceof Error ? erreur : new Error(String(erreur));
    const message = `${e.name}: ${e.message}`.slice(0, 500);
    if (envoyees >= 10 || deja.has(message)) return;
    deja.add(message);
    envoyees += 1;
    const version = `${Constants.expoConfig?.version ?? '?'} (${Platform.OS === 'ios' ? Constants.expoConfig?.ios?.buildNumber : Constants.expoConfig?.android?.versionCode})`;
    void supabase
      .rpc('signaler_erreur', {
        source: 'appli',
        message,
        pile: e.stack?.slice(0, 4000),
        adresse: ecran,
        plateforme: Platform.OS,
        version,
      })
      .then(() => undefined, () => undefined);
  } catch {
    // La remontée ne doit jamais aggraver la panne.
  }
}

type GestionnaireGlobal = (erreur: unknown, fatale?: boolean) => void;
type ErrorUtilsRN = { getGlobalHandler(): GestionnaireGlobal; setGlobalHandler(f: GestionnaireGlobal): void };

/** Branchée une fois au démarrage : toute erreur non rattrapée est remontée, puis traitée comme avant. */
export function installerRemonteeErreurs() {
  const utils = (globalThis as { ErrorUtils?: ErrorUtilsRN }).ErrorUtils;
  if (!utils || __DEV__) return;
  const precedent = utils.getGlobalHandler();
  utils.setGlobalHandler((erreur, fatale) => {
    remonterErreur(erreur);
    precedent(erreur, fatale);
  });
}
