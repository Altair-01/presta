import { langueTexteJuridique } from '@presta/schemas';
import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { bornerDuree, optionsCookies } from './lib/supabase/cookies';
import { heureAuthentification } from './lib/supabase/jeton';
import { ADRESSE_SITE, ANCIENNE_ADRESSE } from './lib/indexation';
import { CLE_CAPTCHA, ORIGINE_TURNSTILE } from './lib/captcha';
import { estLectureAutomatique, estRobotAdmis, estSiteEnLigne } from './lib/robots';
import { langueDeLAdresse, versionDans } from './lib/seo';
import { CLE_APERCU, CONSTRUCTION_ACTIVE, COOKIE_APERCU, pageConstruction, resteOuvert } from './lib/construction';

const supabase = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'https://exemple.supabase.co');

/** Pages réservées à une personne connectée : jamais en cache, et hors session on les quitte. */
const PRIVEES = /^\/(compte|messages|reservations|favoris|notifications|espace|admin|devis|avis|litiges|nouveau-mot-de-passe)(\/|$)/;

// ─── Limites de session ──────────────────────────────────────────────────────
// Deux cookies HttpOnly, posés ici : l'heure de la dernière activité et celle
// de l'ouverture de la session. Au-delà des limites réglées par l'équipe
// (Paramètres → Sécurité), la session est fermée à la requête suivante — le
// compte à rebours de la page (SurveillanceSession) la ferme avant, quand
// l'onglet est ouvert.
const COOKIE_ACTIVITE = 'presta-activite';
const COOKIE_OUVERTURE = 'presta-ouverture';
const OPTIONS_TEMOINS = { ...optionsCookies, maxAge: 60 * 60 * 24 * 90 };

type Limites = { inactivite: number; inactiviteEquipe: number; dureeMax: number };
let limitesEnCache: { valeurs: Limites; jusqua: number } | null = null;

/** Limites en secondes, relues au plus toutes les cinq minutes. */
async function limites(client: SupabaseClient): Promise<Limites> {
  if (limitesEnCache && limitesEnCache.jusqua > Date.now()) return limitesEnCache.valeurs;
  const { data, error } = await client.rpc('limites_session');
  const d = (data ?? {}) as { inactivite_minutes?: number; inactivite_equipe_minutes?: number; duree_max_jours?: number };
  const valeurs = {
    inactivite: (d.inactivite_minutes ?? 60) * 60,
    inactiviteEquipe: (d.inactivite_equipe_minutes ?? 30) * 60,
    dureeMax: (d.duree_max_jours ?? 30) * 86_400,
  };
  // En cas d'échec, les valeurs par défaut, et on réessaie vite.
  limitesEnCache = { valeurs, jusqua: Date.now() + (error ? 60_000 : 5 * 60_000) };
  return valeurs;
}

/** Horodatage d'un cookie de session : absent, illisible ou dans le futur, il ne compte pas. */
function horodatage(requete: NextRequest, nom: string, maintenant: number): number | null {
  const valeur = Number(requete.cookies.get(nom)?.value);
  return Number.isFinite(valeur) && valeur > 0 && valeur <= maintenant ? valeur : null;
}

/**
 * Ce qui compte comme activité : une page ouverte, une navigation dans le
 * site, une action, ou le signal de la page quand on s'en sert
 * (/api/activite). Pas le préchargement des liens, ni le renouvellement
 * automatique du jeton (/api/session) : un onglet oublié ne se garde pas en vie.
 */
function estActivite(requete: NextRequest): boolean {
  if (requete.headers.get('next-router-prefetch')) return false;
  if (requete.nextUrl.pathname === '/api/activite') return requete.method === 'POST';
  if (requete.nextUrl.pathname.startsWith('/api/')) return false;
  return (
    requete.headers.get('sec-fetch-mode') === 'navigate' ||
    requete.headers.get('rsc') === '1' ||
    requete.headers.has('next-action')
  );
}

/**
 * Politique de sécurité à nonce : seuls les scripts portant le nonce de cette
 * requête s'exécutent (ceux de Next, qui le lit dans l'en-tête de la requête),
 * et ceux qu'ils chargent eux-mêmes. Un script injecté dans une page ne
 * s'exécute pas. (La session, elle, est en cookies HttpOnly, hors de portée
 * des scripts.)
 */
function politique(nonce: string) {
  const dev = process.env.NODE_ENV === 'development';
  // CAPTCHA (lib/captcha.ts) : script et cadre de Cloudflare. Permis sur toutes
  // les pages, car on arrive sur la connexion sans recharger la page (la
  // politique reste celle de la page d'arrivée) ; seuls les formulaires
  // d'identification chargent effectivement le script. Le domaine dans
  // script-src ne sert qu'aux navigateurs qui ignorent 'strict-dynamic'.
  const turnstile = CLE_CAPTCHA ? ` ${ORIGINE_TURNSTILE}` : '';
  return [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${turnstile}${dev ? " 'unsafe-eval'" : ''}`,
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
    `frame-src 'self'${turnstile}`,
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
  // Lecture automatique (robots d'IA, aspirateurs, scripts) : refusée sur le site
  // en ligne (lib/robots.ts). robots.txt et le plan du site, hors de ce filtre,
  // restent lisibles : un robot poli y apprend qu'il n'est pas le bienvenu.
  // La sonde de disponibilité (/api/sante) en est une, par nature : elle passe.
  if (
    requete.nextUrl.pathname !== '/api/sante' &&
    estSiteEnLigne(requete.headers.get('host')) &&
    estLectureAutomatique(requete.headers.get('user-agent'))
  ) {
    return new NextResponse('Accès automatique refusé.', {
      status: 403,
      headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' },
    });
  }

  // L'ancienne adresse renvoie vers le domaine, chemin et paramètres compris :
  // liens déjà partagés, favoris, fiches envoyées par message. Seul l'alias de
  // production est concerné ; les aperçus de déploiement gardent leur adresse.
  if (requete.headers.get('host') === ANCIENNE_ADRESSE) {
    return NextResponse.redirect(new URL(requete.nextUrl.pathname + requete.nextUrl.search, ADRESSE_SITE), 308);
  }

  // Site en construction (lib/construction.ts) : page d'attente partout, sauf ce dont
  // l'application et l'équipe ont besoin, et sauf pour qui a la clé d'aperçu.
  if (CONSTRUCTION_ACTIVE) {
    const apercu = requete.nextUrl.searchParams.get('apercu');
    if (apercu && CLE_APERCU && (apercu === CLE_APERCU || apercu === 'fin')) {
      const sans = new URL(requete.nextUrl);
      sans.searchParams.delete('apercu');
      const redirection = NextResponse.redirect(sans);
      if (apercu === 'fin') redirection.cookies.delete(COOKIE_APERCU);
      else redirection.cookies.set(COOKIE_APERCU, CLE_APERCU, { ...optionsCookies, maxAge: 60 * 60 * 24 * 30 });
      return redirection;
    }
    const admis = CLE_APERCU !== '' && requete.cookies.get(COOKIE_APERCU)?.value === CLE_APERCU;
    if (!admis && !resteOuvert(requete.nextUrl.pathname)) {
      const choix = requete.cookies.get('langue')?.value;
      const langue =
        langueDeLAdresse(requete.nextUrl.pathname) ??
        (choix === 'en' || (!choix && (requete.headers.get('accept-language') ?? '').trim().toLowerCase().startsWith('en')) ? 'en' : 'fr');
      return new NextResponse(pageConstruction(langue), {
        status: 503,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
          'Retry-After': '86400',
          'X-Robots-Tag': 'noindex',
          'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
        },
      });
    }
  }

  // Pages publiques en deux langues (lib/seo.ts) : la langue suit l'adresse. Qui a
  // choisi l'anglais (cookie), ou dont le navigateur le demande sans choix fait,
  // passe sur la version /en ; jamais un moteur de recherche, qui doit voir
  // chaque version à sa place.
  const langueUrl = langueDeLAdresse(requete.nextUrl.pathname);
  if (langueUrl === 'fr' && requete.method === 'GET' && !requete.headers.has('rsc') && !estRobotAdmis(requete.headers.get('user-agent'))) {
    const choix = requete.cookies.get('langue')?.value;
    const navigateur = (requete.headers.get('accept-language') ?? '').trim().toLowerCase().startsWith('en');
    if (choix === 'en' || (!choix && navigateur)) {
      const anglais = new URL(versionDans('en', requete.nextUrl.pathname) + requete.nextUrl.search, requete.nextUrl);
      return NextResponse.redirect(anglais, 307);
    }
  }
  // Les textes n'ont pas de jumeau /en : leur interface suit le choix de
  // l'application, même si le navigateur intégré conserve un autre cookie.
  const langueTexte = langueTexteJuridique(requete.nextUrl.pathname, requete.nextUrl.searchParams.get('langue'));
  if (langueTexte || langueUrl) requete.headers.set('x-langue-url', (langueTexte ?? langueUrl)!);
  else requete.headers.delete('x-langue-url');

  const nonce = btoa(crypto.randomUUID());
  const csp = politique(nonce);
  requete.headers.set('x-nonce', nonce);
  // L'adresse demandée, pour les pages qui renvoient vers la connexion : on y
  // reviendra ensuite, paramètres compris.
  requete.headers.set('x-chemin', requete.nextUrl.pathname + requete.nextUrl.search);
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
          liste.forEach(({ name, value, options }) => reponse.cookies.set(name, value, bornerDuree(options)));
        },
      },
    },
  );
  const {
    data: { user },
    error: erreurSession,
  } = await clientSession.auth.getUser();

  const chemin = requete.nextUrl.pathname;
  const maintenant = Math.floor(Date.now() / 1000);
  if (user) {
    const l = await limites(clientSession as unknown as SupabaseClient);
    // Ouverture : l'heure signée du jeton d'abord. Dernière activité : jamais avant l'ouverture,
    // et un cookie manquant ne vaut pas « à l'instant » — sans lui, c'est l'ouverture qui compte.
    const {
      data: { session },
    } = await clientSession.auth.getSession();
    const ouverture =
      heureAuthentification(session?.access_token) ?? horodatage(requete, COOKIE_OUVERTURE, maintenant) ?? maintenant;
    const derniere = Math.max(horodatage(requete, COOKIE_ACTIVITE, maintenant) ?? ouverture, ouverture);
    // L'espace d'administration a sa propre limite, plus courte.
    const inactivite = chemin.startsWith('/admin') ? l.inactiviteEquipe : l.inactivite;
    const raison = maintenant - ouverture > l.dureeMax ? 'duree' : maintenant - derniere > inactivite ? 'inactivite' : null;

    if (raison) {
      // Session fermée côté serveur : le jeton de renouvellement est révoqué et
      // les cookies effacés (par setAll ci-dessus).
      await clientSession.auth.signOut({ scope: 'local' });
      reponse.cookies.delete(COOKIE_ACTIVITE);
      reponse.cookies.delete(COOKIE_OUVERTURE);
      if (PRIVEES.test(chemin) && estActivite(requete) && !requete.headers.has('next-action')) {
        const connexion = new URL('/connexion', requete.nextUrl);
        connexion.searchParams.set('raison', raison);
        connexion.searchParams.set('retour', chemin + requete.nextUrl.search);
        const redirection = NextResponse.redirect(connexion);
        reponse.cookies.getAll().forEach((c) => redirection.cookies.set(c));
        return redirection;
      }
    } else {
      if (!requete.cookies.has(COOKIE_OUVERTURE)) reponse.cookies.set(COOKIE_OUVERTURE, String(ouverture), OPTIONS_TEMOINS);
      // Une écriture par minute au plus : inutile de reposer le cookie à chaque requête.
      if (!requete.cookies.has(COOKIE_ACTIVITE) || (estActivite(requete) && maintenant - derniere >= 60)) {
        reponse.cookies.set(COOKIE_ACTIVITE, String(maintenant), OPTIONS_TEMOINS);
      }
    }
  } else {
    // Session refusée par l'authentification (compte supprimé, session fermée) :
    // ses cookies restaient, et la base refusait toute requête de la page, publique
    // comprise (« Cette page n'a pas pu s'afficher »). On les efface. Une panne
    // réseau (pas de statut 401/403) ne coûte jamais la session.
    const statut = (erreurSession as { status?: number } | null)?.status;
    const perimes = statut === 401 || statut === 403 ? requete.cookies.getAll().filter((c) => c.name.startsWith('sb-')) : [];
    if (perimes.length) {
      perimes.forEach((c) => requete.cookies.delete(c.name));
      reponse = NextResponse.next({ request: requete });
      perimes.forEach((c) => reponse.cookies.delete(c.name));
    }
    if (requete.cookies.has(COOKIE_ACTIVITE) || requete.cookies.has(COOKIE_OUVERTURE)) {
      // Plus de session : on repart de zéro à la prochaine connexion.
      reponse.cookies.delete(COOKIE_ACTIVITE);
      reponse.cookies.delete(COOKIE_OUVERTURE);
    }
  }

  reponse.headers.set('Content-Security-Policy', csp);
  // Une page ouverte explicitement dans une langue garde celle-ci pour la
  // recherche, la connexion et les pages sans jumeau. Un préchargement de lien
  // ne doit jamais modifier le choix de la personne.
  const langueExplicite = langueTexte ?? langueUrl;
  if (langueExplicite && requete.method === 'GET' && requete.headers.get('sec-fetch-dest') === 'document' && estActivite(requete) && !estRobotAdmis(requete.headers.get('user-agent'))) {
    reponse.cookies.set('langue', langueExplicite, { path: '/', maxAge: 31536000, sameSite: 'lax', secure: requete.nextUrl.protocol === 'https:' });
  }
  // Pages privées : jamais en cache partagé (CDN, proxy), ni rejouées depuis le cache.
  if (PRIVEES.test(chemin)) {
    reponse.headers.set('Cache-Control', 'private, no-store, max-age=0');
  }
  return reponse;
}

export const config = {
  // Toutes les pages, accueil compris ; pas les fichiers statiques, ni les envois
  // de la mesure d'audience (/_vercel, lib/mesure.ts).
  matcher: ['/', '/((?!_next/static|_next/image|_vercel|favicon\\.svg|favicon\\.ico|.*\\.(?:html|js|svg|png|ico|jpg|jpeg|webp|txt|xml)$).+)'],
};
