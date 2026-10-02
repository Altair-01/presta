import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import type { Database } from '@presta/types';
import { bornerDuree, optionsCookies } from './cookies';

/**
 * Client côté serveur, avec la session du visiteur s'il en a une. Les règles
 * d'accès (RLS) s'appliquent comme dans l'application : le serveur web ne
 * détient aucune clé privilégiée.
 */
export async function supabaseServeur() {
  const pot = await cookies();
  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: optionsCookies,
      cookies: {
        getAll: () => pot.getAll(),
        setAll: (liste) => {
          try {
            liste.forEach(({ name, value, options }) => pot.set(name, value, bornerDuree(options)));
          } catch {
            // Appelé depuis un composant serveur : le proxy s'en charge.
          }
        },
      },
    },
  );
}
