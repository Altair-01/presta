import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { destinationSure } from './destination';

/**
 * Vers la connexion, avec retour à la page demandée (paramètres compris) :
 * le proxy transmet l'adresse dans `x-chemin`.
 */
export async function versConnexion(repli: string): Promise<never> {
  const chemin = destinationSure((await headers()).get('x-chemin'), repli);
  redirect(`/connexion?retour=${encodeURIComponent(chemin)}`);
}
