/**
 * Référencement. Tant que le lancement n'est pas décidé, rien n'est indexé :
 * l'ouvrir, c'est régler `INDEXATION=ouverte` dans les variables du projet
 * Vercel, puis redéployer.
 */
export const INDEXATION_OUVERTE = process.env.INDEXATION === 'ouverte';
// Domaine de la plateforme depuis le 28/09/2026 (presta-konnect.vercel.app reste servi).
export const ADRESSE_SITE = (process.env.NEXT_PUBLIC_SITE_URL ?? 'https://prestakonnect.com').replace(/\/$/, '');

/** Pages réservées aux comptes ou à l'équipe : jamais indexées. */
export const CHEMINS_PRIVES = [
  '/admin', '/compte', '/messages', '/reservations', '/favoris', '/notifications', '/espace', '/devis', '/avis',
  '/litiges', '/nouveau-mot-de-passe', '/api', '/auth',
];
