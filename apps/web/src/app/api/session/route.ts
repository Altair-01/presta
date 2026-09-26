import { NextResponse, type NextRequest } from 'next/server';
import { supabaseServeur } from '@/lib/supabase/serveur';

export const dynamic = 'force-dynamic';

const ENTETES = { 'Cache-Control': 'private, no-store, max-age=0' };

/**
 * Jeton d'accès de la session, pour le client Supabase du navigateur.
 *
 * La session vit dans des cookies HttpOnly que la page ne peut pas lire. Le
 * serveur la valide (et la renouvelle au besoin), puis ne rend que le jeton
 * d'accès, valable une heure : le jeton de rafraîchissement, lui, ne quitte
 * jamais les cookies. Réservé aux requêtes de ce site.
 */
export async function GET(requete: NextRequest) {
  const site = requete.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin') return NextResponse.json({ user: null }, { status: 403, headers: ENTETES });

  const supabase = await supabaseServeur();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ user: null }, { headers: ENTETES });
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) return NextResponse.json({ user: null }, { headers: ENTETES });
  return NextResponse.json({ user, jeton: session.access_token, expire: session.expires_at ?? 0 }, { headers: ENTETES });
}
