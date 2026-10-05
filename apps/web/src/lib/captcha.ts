/**
 * CAPTCHA Cloudflare Turnstile sur l'inscription, la connexion et la demande
 * de réinitialisation du mot de passe (audit du 01/10/2026, ANO-013 ; SCRUM-89).
 *
 * La clé du site est publique : elle figure dans la page. La clé secrète ne se
 * range que dans Supabase (Authentication → Attack Protection), jamais ici.
 *
 * Ordre de mise en route : d'abord le site et l'appli envoient le jeton ;
 * ensuite seulement, on active le CAPTCHA dans Supabase. Activé avant, il
 * refuserait toutes les inscriptions, connexions et réinitialisations.
 */

/** Clé du widget de production (Cloudflare → Turnstile). Vide : pas de CAPTCHA. */
const CLE_PRODUCTION = '0x4AAAAAAFOUSmTH_44HrpIw';

/** Clé d'essai de Cloudflare : toujours valide, sur n'importe quel domaine. */
export const CLE_ESSAI = '1x00000000000000000000AA';

/** Domaine de Cloudflare qui sert le script et le cadre du widget. */
export const ORIGINE_TURNSTILE = 'https://challenges.cloudflare.com';

function baseLocale(adresse: string | undefined): boolean {
  try {
    return ['localhost', '127.0.0.1', '[::1]'].includes(new URL(adresse ?? '').hostname);
  } catch {
    return false;
  }
}

/**
 * La clé suit la base : sur la base locale, la clé d'essai (le parcours complet
 * tourne en développement et dans les tests) ; sinon celle de production.
 * NEXT_PUBLIC_TURNSTILE_SITE_KEY permet d'en forcer une autre, par exemple la
 * clé d'essai « toujours refusé » (2x00000000000000000000AB).
 */
export const CLE_CAPTCHA: string | null =
  process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ||
  (baseLocale(process.env.NEXT_PUBLIC_SUPABASE_URL) ? CLE_ESSAI : CLE_PRODUCTION) ||
  null;
