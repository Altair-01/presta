import { NextResponse, type NextRequest } from 'next/server';

/**
 * Ancienne adresse de l'accueil anglais : retient l'anglais, puis ramène à
 * l'accueil, qui suit désormais la langue choisie (ou celle du navigateur).
 */
export function GET(requete: NextRequest) {
  const reponse = NextResponse.redirect(new URL('/', requete.url));
  reponse.cookies.set('langue', 'en', { path: '/', maxAge: 31536000, sameSite: 'lax', secure: requete.nextUrl.protocol === 'https:' });
  return reponse;
}
