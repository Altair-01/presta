/**
 * Site « en construction » (25/10/2026). Activé par `CONSTRUCTION=active` dans les variables du
 * projet Vercel (ordinaire, pas « sensible »), puis redéploiement ; retiré de même.
 *
 * Toute page publique répond alors 503 (« revenez plus tard » : un moteur de recherche garde les
 * pages connues au lieu de les retirer) avec une page autonome, sans script. Restent ouverts :
 *   - ce dont l'application a besoin : textes juridiques (Profil → Aide, inscription), retours des
 *     liens d'e-mail (/auth), API du site ;
 *   - l'espace d'administration et ce qui y mène (connexion, mot de passe, numéro obligatoire) :
 *     l'équipe valide les prestataires depuis le site.
 * Aperçu du site complet : `CONSTRUCTION_APERCU=<clé>` dans les variables, puis ouvrir
 * `/?apercu=<clé>` (cookie HttpOnly de 30 jours ; `/?apercu=fin` le retire).
 */
export const CONSTRUCTION_ACTIVE = process.env.CONSTRUCTION === 'active';
export const CLE_APERCU = process.env.CONSTRUCTION_APERCU ?? '';
export const COOKIE_APERCU = 'presta-apercu';

const OUVERTS =
  /^\/(api|auth|admin|connexion|mot-de-passe-oublie|nouveau-mot-de-passe|compte\/telephone|mentions-legales|conditions|confidentialite|cookies)(\/|$)/;

/** La page demandée reste-t-elle accessible pendant la construction ? */
export function resteOuvert(chemin: string): boolean {
  return OUVERTS.test(chemin);
}

/** La page « en construction », dans la langue du visiteur. Autonome : styles en ligne, aucun script. */
export function pageConstruction(langue: 'fr' | 'en'): string {
  const fr = langue === 'fr';
  const titre = fr ? 'Presta Konnect arrive bientôt' : 'Presta Konnect is coming soon';
  const texte = fr
    ? 'Nous préparons la plateforme qui vous met en relation avec des prestataires vérifiés partout au Sénégal : événementiel, beauté, couture, maison, dépannage et bien plus.'
    : 'We are getting ready the platform that connects you with verified service providers all over Senegal: events, beauty, tailoring, home, repairs and much more.';
  const suite = fr ? 'Le site et l’application ouvrent très prochainement.' : 'The website and the app open very soon.';
  const contact = fr ? 'Une question ?' : 'A question?';
  return `<!doctype html>
<html lang="${langue}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${titre}</title>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<style>
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body {
    margin: 0; min-height: 100vh; min-height: 100dvh; display: grid; place-items: center; padding: 24px 16px;
    font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    color: #35150F; background: #FFFAF5 radial-gradient(60rem 30rem at 50% -10%, #FFE3CC 0%, transparent 70%) no-repeat;
  }
  main { max-width: 34rem; text-align: center; display: grid; gap: 20px; justify-items: center; }
  .marque { display: flex; align-items: center; gap: 10px; font-weight: 800; font-size: 22px; letter-spacing: -0.01em; }
  .marque svg { width: 40px; height: 40px; }
  h1 { margin: 8px 0 0; font-size: clamp(28px, 6vw, 40px); line-height: 1.15; font-weight: 800; letter-spacing: -0.02em; text-wrap: balance; }
  h1 span { color: #E5532A; }
  p { margin: 0; font-size: 17px; line-height: 1.6; color: #5C4038; }
  .etat { display: inline-flex; align-items: center; gap: 8px; padding: 8px 14px; border-radius: 999px; background: #fff; font-weight: 600; font-size: 15px; box-shadow: 0 1px 3px rgba(53, 21, 15, 0.08); }
  .etat::before { content: ''; flex-shrink: 0; width: 10px; height: 10px; border-radius: 50%; background: linear-gradient(135deg, #FF9F43, #FF6B3D); }
  .contact { font-size: 15px; color: #7D6A61; }
  a { color: #C4431F; font-weight: 600; }
  a:focus-visible { outline: 3px solid #E5532A; outline-offset: 3px; border-radius: 4px; }
</style>
</head>
<body>
<main>
  <div class="marque">
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <defs>
        <linearGradient id="f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FF7A3D"/><stop offset="1" stop-color="#F04E2A"/></linearGradient>
        <linearGradient id="p" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FF9F43"/><stop offset="1" stop-color="#FF6B3D"/></linearGradient>
        <linearGradient id="s" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#FFCA57"/><stop offset="1" stop-color="#FFA348"/></linearGradient>
        <clipPath id="c"><rect x="6" y="4" width="9" height="24" rx="4.5"/><rect x="6" y="4" width="20" height="16" rx="8"/></clipPath>
      </defs>
      <rect x="6" y="4" width="9" height="24" rx="4.5" fill="url(#f)"/>
      <rect x="6" y="4" width="20" height="16" rx="8" fill="url(#p)"/>
      <circle cx="11.5" cy="10.5" r="7" fill="url(#s)" clip-path="url(#c)"/>
    </svg>
    Presta Konnect
  </div>
  <h1>${fr ? 'Le site est <span>en construction</span>' : 'The website is <span>under construction</span>'}</h1>
  <p>${texte}</p>
  <div class="etat">${suite}</div>
  <p class="contact">${contact} <a href="mailto:contact@prestakonnect.com">contact@prestakonnect.com</a></p>
</main>
</body>
</html>`;
}
