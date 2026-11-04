/**
 * Texte d'une notification dans la langue de l'écran (04/11/2026).
 *
 * Le serveur écrit chaque notification en français et en anglais (`textes`) ; `titre` et
 * `corps` restent dans la langue du destinataire au moment de l'envoi (push, builds
 * anciennes). Une notification d'avant n'a que ce texte-là : son titre, toujours l'un de
 * ceux ci-dessous, se traduit dans les deux sens ; son corps reste dans sa langue d'origine.
 */
import type { Langue } from './noyau';

export interface TextesNotification {
  titre: string;
  corps: string;
  textes?: unknown;
}

/** Titres écrits par le serveur (migrations), français → anglais. */
const TITRES: [string, string][] = [
  ['Nouvelle demande', 'New request'],
  ['Demande urgente', 'Urgent request'],
  ['Nouvelle réservation', 'New booking'],
  ['Réservation confirmée', 'Booking confirmed'],
  ['Demande refusée', 'Request declined'],
  ['Demande annulée', 'Request cancelled'],
  ['Réservation annulée', 'Booking cancelled'],
  ['Pas encore de réponse', 'No reply yet'],
  ['Demande sans réponse', 'Request without reply'],
  ['Demande à traiter', 'Request to answer'],
  ['Demande expirée', 'Request expired'],
  ['La série continue', 'The series continues'],
  ["C'est demain", "It's tomorrow"],
  ['Prestation terminée ?', 'Service completed?'],
  ['Confirmez la prestation', 'Confirm the service'],
  ["Comment s'est passée la prestation ?", 'How did it go?'],
  ['Proposition de report', 'Reschedule request'],
  ['Report accepté', 'Reschedule accepted'],
  ['Report refusé', 'Reschedule declined'],
  ['Report sans réponse', 'Reschedule expired'],
  ['Litige ouvert', 'Dispute opened'],
  ["Litige : message de l'équipe", 'Dispute: message from the team'],
  ["Litige : décision de l'équipe", 'Dispute: the team’s decision'],
  ['Numéro de téléphone enregistré', 'Phone number saved'],
  ['Numéro de téléphone changé', 'Phone number changed'],
  ['Numéro de téléphone retiré', 'Phone number removed'],
];
const VERS_EN = new Map(TITRES);
const VERS_FR = new Map(TITRES.map(([fr, en]) => [en, fr]));

function textesDe(textes: unknown, langue: Langue): { titre: string; corps: string } | null {
  if (!textes || typeof textes !== 'object') return null;
  const t = (textes as Record<string, unknown>)[langue];
  if (!t || typeof t !== 'object') return null;
  const { titre, corps } = t as Record<string, unknown>;
  return typeof titre === 'string' && typeof corps === 'string' ? { titre, corps } : null;
}

/** Titre et corps à afficher dans `langue` ; un type ou un format inconnu retombe sur le texte reçu. */
export function texteNotification(langue: Langue, n: TextesNotification): { titre: string; corps: string } {
  const traduit = textesDe(n.textes, langue);
  if (traduit) return traduit;
  const titre = (langue === 'en' ? VERS_EN.get(n.titre) : VERS_FR.get(n.titre)) ?? n.titre;
  return { titre, corps: n.corps };
}
