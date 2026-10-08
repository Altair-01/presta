/**
 * Lecture automatique du site : refusée par mesure de sécurité (proxy.ts),
 * qu'il s'agisse de robots d'IA, d'aspirateurs de sites ou de scripts. Les
 * moteurs de recherche restent soumis à robots.txt (fermé tant que le lancement
 * n'est pas décidé), et les aperçus de liens passent : une fiche partagée sur
 * WhatsApp garde son aperçu.
 *
 * Une signature d'agent se falsifie : ce filtre arrête les robots qui se
 * déclarent et les scripts sans précaution, pas un aspirateur déterminé. Pour
 * celui-là : le pare-feu de Vercel (protection contre les robots, limites de
 * débit).
 */

/** Robots d'IA et d'aspiration connus, tels qu'ils signent leurs requêtes. */
export const ROBOTS_IA = [
  'GPTBot', 'ChatGPT-User', 'OAI-SearchBot', 'ClaudeBot', 'Claude-User', 'Claude-SearchBot', 'Claude-Web', 'anthropic-ai',
  'CCBot', 'PerplexityBot', 'Perplexity-User', 'Bytespider', 'Amazonbot', 'meta-externalagent', 'meta-externalfetcher',
  'FacebookBot', 'cohere-ai', 'cohere-training-data-crawler', 'Diffbot', 'ImagesiftBot', 'Omgilibot', 'omgili', 'YouBot',
  'Timpibot', 'AI2Bot', 'Ai2Bot-Dolma', 'img2dataset', 'MistralAI-User', 'PanguBot', 'Kangaroo Bot', 'DataForSeoBot',
  'TikTokSpider', 'ICC-Crawler', 'Webzio-Extended', 'iaskspider',
];

/** Jetons de robots.txt seulement (ces services lisent avec le robot de leur moteur). */
export const JETONS_IA = [...ROBOTS_IA, 'Google-Extended', 'Applebot-Extended'];

/** Outils de lecture automatisée : bibliothèques HTTP, navigateurs sans écran, aspirateurs de sites. */
const OUTILS = [
  'python-requests', 'python-urllib', 'aiohttp', 'httpx', 'scrapy', 'go-http-client', 'java/', 'okhttp',
  'apache-httpclient', 'libwww-perl', 'curl/', 'wget', 'node-fetch', 'axios/', 'undici', 'headlesschrome', 'phantomjs',
  'colly', 'httrack', 'sitesucker', 'webcopier', 'offline explorer', 'webzip', 'teleport pro',
];

/** Toujours admis : aperçus de liens partagés, et moteurs de recherche (que robots.txt tient). */
const ADMIS = [
  'facebookexternalhit', 'whatsapp', 'twitterbot', 'linkedinbot', 'slackbot', 'telegrambot', 'discordbot',
  'pinterestbot', 'skypeuripreview', 'googlebot', 'google-inspectiontool', 'bingbot', 'duckduckbot', 'yandexbot',
  'applebot',
];

const REFUSES = [...ROBOTS_IA.map((r) => r.toLowerCase()), ...OUTILS];

/** Moteur de recherche ou aperçu de lien : jamais redirigé selon la langue du navigateur. */
export function estRobotAdmis(agent: string | null): boolean {
  const ua = (agent ?? '').toLowerCase();
  return ADMIS.some((m) => ua.includes(m)) || /bot|crawler|spider/.test(ua);
}

/** Vrai si la requête vient d'un robot ou d'un outil de lecture automatisée. */
export function estLectureAutomatique(agent: string | null): boolean {
  const ua = (agent ?? '').trim().toLowerCase();
  // Sans signature (ou celle du fetch de Node) : un script, pas un navigateur.
  if (!ua || ua === 'node') return true;
  if (ADMIS.some((m) => ua.includes(m))) return false;
  return REFUSES.some((m) => ua.includes(m));
}

/**
 * Le site en ligne : le filtre ne vaut que là (en local, les tests passent par
 * des scripts), comme la mesure d'audience (components/Mesure.tsx).
 */
export function estSiteEnLigne(hote: string | null): boolean {
  const h = (hote ?? '').split(':')[0].toLowerCase();
  return h === 'prestakonnect.com' || h.endsWith('.prestakonnect.com') || h.endsWith('.vercel.app');
}
