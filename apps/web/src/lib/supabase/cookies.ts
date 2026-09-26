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
