/**
 * Choix des cookies déjà fait (refus) : le bandeau de la première visite, fixé en bas de l'écran,
 * recouvrirait sinon des boutons. Le bandeau lui-même est testé à part (e2e/cookies.spec.ts).
 */
export const choixCookiesFait = {
  cookies: [
    { name: 'consentement', value: 'refus', domain: 'localhost', path: '/', expires: -1, httpOnly: false, secure: false, sameSite: 'Lax' as const },
  ],
  origins: [],
};
