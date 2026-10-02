/**
 * Cookies de session : HttpOnly — aucun script de la page ne les lit, pas même
 * un script injecté. Le navigateur n'obtient qu'un jeton d'accès d'une heure,
 * par `/api/session`, jamais le jeton de rafraîchissement. `Secure` dès que le
 * site est servi en HTTPS, `SameSite=Lax` (pas d'envoi depuis un autre site,
 * sauf navigation).
 */
export const optionsCookies = {
  path: '/',
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  httpOnly: true,
  maxAge: 60 * 60 * 24 * 365,
};

/**
 * @supabase/ssr impose 400 jours à ses cookies, quelles que soient les options
 * passées ; la politique de confidentialité annonce un an au plus (audit du
 * 01/10/2026). On ramène la durée à l'écriture, sans toucher aux effacements
 * (durée nulle) ni aux cookies de session (sans durée).
 */
export function bornerDuree<T extends { maxAge?: number }>(options: T | undefined): T & { maxAge?: number } {
  const o = { ...(options ?? ({} as T)) };
  if (o.maxAge !== undefined && o.maxAge > optionsCookies.maxAge) o.maxAge = optionsCookies.maxAge;
  return o;
}
