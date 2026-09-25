import { NextResponse, type NextRequest } from 'next/server';
import { supabaseServeur } from '@/lib/supabase/serveur';

/**
 * Retour des liens envoyés par e-mail (confirmation d'adresse, mot de passe
 * oublié) : on échange le code contre une session, puis on reprend la suite.
 */
export async function GET(requete: NextRequest) {
  const url = new URL(requete.url);
  const code = url.searchParams.get('code');
  const suite = url.searchParams.get('suite') ?? '/recherche';
  // Seulement une adresse de ce site : pas de redirection ouverte.
  const destination = suite.startsWith('/') && !suite.startsWith('//') ? suite : '/recherche';
  if (code) {
    const supabase = await supabaseServeur();
    await supabase.auth.exchangeCodeForSession(code);
  }
  return NextResponse.redirect(new URL(destination, url.origin));
}
