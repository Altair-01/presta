import { remonterErreur } from './lib/remontee';

// Supervision (ANO-014) : erreurs non rattrapées du navigateur.
try {
  window.addEventListener('error', (e) => remonterErreur('site', e.error ?? e.message, location.pathname));
  window.addEventListener('unhandledrejection', (e) => remonterErreur('site', e.reason, location.pathname));
} catch {
  // Jamais bloquant.
}
