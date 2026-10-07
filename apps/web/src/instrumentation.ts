import type { Instrumentation } from 'next';
import { remonterErreur } from './lib/remontee';

/**
 * Supervision (ANO-014) : erreurs du serveur (rendu, actions, routes), avec
 * leur empreinte (`digest`) — celle que la page d'erreur montre au navigateur.
 */
export const onRequestError: Instrumentation.onRequestError = async (erreur, requete, contexte) => {
  const digest = typeof erreur === 'object' && erreur !== null && 'digest' in erreur ? String(erreur.digest) : null;
  const e = erreur instanceof Error ? erreur : new Error(String(erreur));
  if (digest) e.message = `${e.message} [${digest}]`;
  await remonterErreur('serveur', e, `${contexte.routeType} ${contexte.routePath} (${requete.method})`);
};
