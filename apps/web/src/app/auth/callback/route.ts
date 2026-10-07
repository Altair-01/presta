import { NextResponse, type NextRequest } from 'next/server';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { destinationSure } from '@/lib/destination';

/**
 * Retour des liens envoyés par e-mail (confirmation d'adresse, mot de passe
 * oublié) : on échange le code contre une session, puis on reprend la suite.
 *
 * Quand le lien n'ouvre pas de session, on le dit au lieu de mener à une page
 * qui échouerait plus loin :
 * - mot de passe oublié → la demande d'un nouveau lien, avec l'explication ;
 * - confirmation d'adresse → la connexion. Un code reçu prouve que l'adresse
 *   est confirmée (Supabase ne le donne qu'après) ; une erreur, que le lien a
 *   déjà servi ou expiré.
 */
export async function GET(requete: NextRequest) {
  const url = new URL(requete.url);
  const code = url.searchParams.get('code');
  // Seulement une adresse de ce site : pas de redirection ouverte.
  const destination = destinationSure(url.searchParams.get('suite'));
  const [chemin, parametres] = destination.split('?');
  const reinitialisation = chemin === '/nouveau-mot-de-passe';
  const retour = destinationSure(new URLSearchParams(parametres ?? '').get('retour'));
  const vers = (adresse: string) => NextResponse.redirect(new URL(adresse, url.origin));

  let echec: 'lien' | 'confirmee' | null = url.searchParams.has('error') || url.searchParams.has('error_code') ? 'lien' : null;
  if (code && !echec) {
    const supabase = await supabaseServeur();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) echec = 'confirmee';
  }
  if (!echec) return vers(destination);
  // Changement d'adresse : le lien a confirmé côté Supabase, même si le code ne
  // s'échange pas ici (autre navigateur, ou ouvert depuis l'appli).
  if (chemin === '/compte' && echec === 'confirmee') return vers(destination);
  if (reinitialisation) return vers(`/mot-de-passe-oublie?erreur=lien&retour=${encodeURIComponent(retour)}`);
  return vers(`/connexion?raison=${echec}&retour=${encodeURIComponent(destination)}`);
}
