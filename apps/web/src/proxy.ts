import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';

/**
 * Rafraîchit la session Supabase à chaque page : le jeton expire toutes les
 * heures, et un composant serveur ne peut pas réécrire les cookies lui-même.
 */
export async function proxy(requete: NextRequest) {
  let reponse = NextResponse.next({ request: requete });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => requete.cookies.getAll(),
        setAll: (liste) => {
          liste.forEach(({ name, value }) => requete.cookies.set(name, value));
          reponse = NextResponse.next({ request: requete });
          liste.forEach(({ name, value, options }) => reponse.cookies.set(name, value, options));
        },
      },
    },
  );
  await supabase.auth.getUser();
  return reponse;
}

export const config = {
  // Ni les fichiers statiques, ni le site vitrine.
  matcher: ['/((?!_next/static|_next/image|favicon\\.svg|.*\\.(?:html|js|svg|png|jpg|jpeg|webp|txt)$|en$).+)'],
};
