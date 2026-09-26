/**
 * Cookies de session : `Secure` dès que le site est servi en HTTPS, `SameSite=Lax`
 * (pas d'envoi depuis un autre site, sauf navigation). Ils ne peuvent pas être
 * HttpOnly : le client du navigateur lit la session pour appeler Supabase
 * directement. La politique de sécurité (scripts à nonce) en est le rempart.
 */
export const optionsCookies = {
  path: '/',
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  maxAge: 60 * 60 * 24 * 365,
};
