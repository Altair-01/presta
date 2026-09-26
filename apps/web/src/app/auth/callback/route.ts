import { NextResponse, type NextRequest } from 'next/server';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { destinationSure } from '@/lib/destination';

/**
 * Retour des liens envoyés par e-mail (confirmation d'adresse, mot de passe
 * oublié) : on échange le code contre une session, puis on reprend la suite.
 */
export async function GET(requete: NextRequest) {
  const url = new URL(requete.url);
  const code = url.searchParams.get('code');
  // Seulement une adresse de ce site : pas de redirection ouverte.
  const destination = destinationSure(url.searchParams.get('suite'));
  if (code) {
    const supabase = await supabaseServeur();
    await supabase.auth.exchangeCodeForSession(code);
  }
  return NextResponse.redirect(new URL(destination, url.origin));
}
