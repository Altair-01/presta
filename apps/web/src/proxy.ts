import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import { optionsCookies } from './lib/supabase/cookies';

const supabase = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'https://exemple.supabase.co');

/**
 * Politique de sécurité à nonce : seuls les scripts portant le nonce de cette
 * requête s'exécutent (ceux de Next, qui le lit dans l'en-tête de la requête),
 * et ceux qu'ils chargent eux-mêmes. Un script injecté dans une page ne
 * s'exécute pas. (La session, elle, est en cookies HttpOnly, hors de portée
 * des scripts.)
 */
function politique(nonce: string) {
  const dev = process.env.NODE_ENV === 'development';
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`,
    // Balises <style> : seulement celles de ce site (aucune en ligne en
    // production). Attributs style="" : permis — React en pose, et un attribut
    // ne peut ni charger ni exfiltrer quoi que ce soit. La première directive
    // sert de repli aux navigateurs qui ignorent les deux suivantes.
    "style-src 'self' 'unsafe-inline'",
    // (En développement, Next injecte ses styles à la volée : un nonce
    // annulerait 'unsafe-inline'.)
    dev ? "style-src-elem 'self' 'unsafe-inline'" : `style-src-elem 'self' 'nonce-${nonce}'`,
    "style-src-attr 'unsafe-inline'",
    `img-src 'self' data: blob: ${supabase.origin}`,
    `media-src 'self' blob: ${supabase.origin}`,
    `connect-src 'self' ${supabase.origin} ${supabase.protocol === 'https:' ? 'wss' : 'ws'}://${supabase.host}`,
    "font-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
}

/**
 * Rafraîchit la session Supabase à chaque page (le jeton expire toutes les
 * heures, et un composant serveur ne peut pas réécrire les cookies lui-même),
 * et pose la politique de sécurité de la page.
 */
export async function proxy(requete: NextRequest) {
  const nonce = btoa(crypto.randomUUID());
  const csp = politique(nonce);
  requete.headers.set('x-nonce', nonce);
  requete.headers.set('Content-Security-Policy', csp);
  let reponse = NextResponse.next({ request: requete });
  const clientSession = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: optionsCookies,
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
  await clientSession.auth.getUser();
  reponse.headers.set('Content-Security-Policy', csp);
  // Pages privées : jamais en cache partagé (CDN, proxy), ni rejouées depuis le cache.
  if (/^\/(compte|messages|reservations|favoris|notifications|espace|admin|devis|avis|litiges|nouveau-mot-de-passe)(\/|$)/.test(requete.nextUrl.pathname)) {
    reponse.headers.set('Cache-Control', 'private, no-store, max-age=0');
  }
  return reponse;
}

export const config = {
  // Toutes les pages, accueil compris ; pas les fichiers statiques.
  matcher: ['/', '/((?!_next/static|_next/image|favicon\\.svg|.*\\.(?:html|js|svg|png|jpg|jpeg|webp|txt|xml)$).+)'],
};
