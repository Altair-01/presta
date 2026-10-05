import Constants from 'expo-constants';
import { env } from './env';

/**
 * CAPTCHA Cloudflare Turnstile sur l'inscription, la connexion et la demande
 * de réinitialisation (SCRUM-89 ; même réglage que le site, voir
 * apps/web/src/lib/captcha.ts).
 *
 * La clé du site est publique. La clé secrète ne se range que dans Supabase
 * (Authentication → Attack Protection). Ordre de mise en route : l'appli et le
 * site envoient le jeton, puis on active le CAPTCHA dans Supabase — activé
 * avant, il refuserait toutes les connexions.
 */

/** Clé du widget de production (Cloudflare → Turnstile), la même que le site. Vide : pas de CAPTCHA. */
const CLE_PRODUCTION = '0x4AAAAAAFOUSmTH_44HrpIw';

/** Clé d'essai de Cloudflare : toujours valide, sur n'importe quel domaine. */
const CLE_ESSAI = '1x00000000000000000000AA';

/**
 * Adresse sous laquelle le widget s'ouvre dans l'appli : Cloudflare n'accepte
 * la clé de production que sur les domaines déclarés pour le widget.
 */
export const ADRESSE_CAPTCHA = 'https://prestakonnect.com';

/**
 * Sans `new URL` : ce module peut être lu avant le polyfill d'URL
 * (lib/supabase.ts). 10.0.2.2 : la machine hôte, vue de l'émulateur Android.
 */
const baseLocale = (adresse: string) => /^https?:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2)(:\d+)?(\/|$)/.test(adresse);

const forcee = Constants.expoConfig?.extra?.turnstileSiteKey;

/**
 * La clé suit la base : clé d'essai sur la base locale, sinon celle de
 * production. TURNSTILE_SITE_KEY, à la build, en impose une autre (essais).
 */
export const CLE_CAPTCHA: string | null =
  (typeof forcee === 'string' && forcee) || (baseLocale(env.supabaseUrl) ? CLE_ESSAI : CLE_PRODUCTION) || null;
