/**
 * Annonce d'une nouvelle version des textes juridiques aux comptes existants (06/11/2026,
 * docs/legal/annonce-0.5.md). Fonctions pures, partagées par le site et l'application.
 *
 * Trois notions à ne jamais confondre : l'annonce **présentée** (la personne l'a eue sous les
 * yeux), l'annonce **fermée** (elle l'a refermée) et les conditions **acceptées** (posées par le
 * serveur à l'inscription). Rien ici n'écrit une acceptation : il n'existe pas d'événement
 * « acceptée ».
 */

/** Ce que rend `mon_annonce_conditions()` (les champs utiles aux écrans). */
export type AnnonceAffichee = {
  version: string;
  titre_fr: string;
  titre_en: string;
  corps_fr: string;
  corps_en: string;
  /** Date d'entrée en vigueur pour ce compte ; nulle tant que l'avocat ne l'a pas arbitrée. */
  date_effet: string | null;
};

export type EvenementAnnonce = 'presentee' | 'fermee';
export type CanalAnnonce = 'site' | 'application';
/** Une note appartient au compte qui a vu l'annonce : le serveur refuse qu'elle parte sous un autre. */
export type NoteAnnonce = { profil: string; version: string; evenement: EvenementAnnonce };

/** Titre et texte dans la langue de l'interface (le français par défaut). */
export function texteAnnonce(a: AnnonceAffichee, langue: string): { titre: string; corps: string } {
  return langue === 'en' ? { titre: a.titre_en, corps: a.corps_en } : { titre: a.titre_fr, corps: a.corps_fr };
}

/**
 * Notes en attente d'envoi (hors ligne) : une seule par compte, version et événement, et une
 * fermeture rend inutile la présentation de la même version (le serveur note les deux).
 */
export function ajouterNote(file: readonly NoteAnnonce[], note: NoteAnnonce): NoteAnnonce[] {
  const meme = (n: NoteAnnonce) => n.profil === note.profil && n.version === note.version;
  if (file.some((n) => meme(n) && (n.evenement === note.evenement || n.evenement === 'fermee'))) return [...file];
  const reste = note.evenement === 'fermee' ? file.filter((n) => !meme(n)) : [...file];
  return [...reste, note];
}

/** Les notes d'un autre compte (changement de compte, déconnexion) ne partent jamais : on les retire. */
export function notesDuCompte(file: readonly NoteAnnonce[], profil: string | null): NoteAnnonce[] {
  return profil ? file.filter((n) => n.profil === profil) : [];
}

/**
 * Part visible d'un élément dans la fenêtre : il compte pour « présenté » quand au moins la
 * moitié de sa hauteur est à l'écran.
 */
export function assezVisible(haut: number, hauteur: number, fenetre: number): boolean {
  if (hauteur <= 0 || fenetre <= 0) return false;
  const visible = Math.min(haut + hauteur, fenetre) - Math.max(haut, 0);
  return visible >= hauteur / 2;
}

/** Une erreur qui ne se corrigera pas en réessayant (annonce retirée, compte non concerné ou autre). */
export function noteDefinitive(erreur: { hint?: string | null; code?: string | null } | null): boolean {
  return !!erreur && ['annonce_inconnue', 'annonce_invalide', 'annonce_autre_compte'].includes(erreur.hint ?? '');
}
