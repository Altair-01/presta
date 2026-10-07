/**
 * Remontée des erreurs du site (ANO-014) vers la base (`signaler_erreur`),
 * où la page Supervision de l'administration les regroupe et la tâche
 * « supervision » alerte l'équipe. Navigateur et serveur ; clé publique
 * seulement, sans identité : le serveur masque e-mails, numéros,
 * identifiants et jetons. Dix au plus par page, jamais deux fois la même.
 */
const deja = new Set<string>();
let envoyees = 0;

/** Bruit qui n'apprend rien : extensions du navigateur, scripts d'autres sites, boucle de ResizeObserver. */
const BRUIT = /ResizeObserver loop|^Script error\.?$|chrome-extension:|moz-extension:|safari-(web-)?extension:/;

export function remonterErreur(source: 'site' | 'serveur', erreur: unknown, adresse?: string) {
  try {
    const e = erreur instanceof Error ? erreur : new Error(typeof erreur === 'string' ? erreur : JSON.stringify(erreur));
    const message = `${e.name}: ${e.message}`.slice(0, 500);
    const pile = e.stack?.slice(0, 4000);
    if (BRUIT.test(message) || (pile && BRUIT.test(pile))) return;
    if (envoyees >= 10 || deja.has(message)) return;
    deja.add(message);
    envoyees += 1;
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const cle = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !cle) return;
    return fetch(`${url}/rest/v1/rpc/signaler_erreur`, {
      method: 'POST',
      headers: { apikey: cle, Authorization: `Bearer ${cle}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        source,
        message,
        pile: pile ?? null,
        adresse: adresse ?? null,
        plateforme: source === 'serveur' ? 'serveur' : 'web',
        version: process.env.NEXT_PUBLIC_VERSION_SITE ?? null,
      }),
      keepalive: true,
    }).then(
      () => undefined,
      () => undefined,
    );
  } catch {
    // La remontée ne doit jamais aggraver la panne.
  }
}
