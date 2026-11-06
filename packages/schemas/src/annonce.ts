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
  /**
   * Date d'entrée en vigueur pour ce compte, calculée par le serveur : la date fixe arbitrée, ou
   * la première présentation **enregistrée** plus le délai. Nulle sinon.
   */
  date_effet: string | null;
  /** Délai relatif (jours depuis la première présentation), sans date fixe ; nul sinon. */
  delai_jours: number | null;
};

/** Ce que la carte ou le bandeau dit de l'entrée en vigueur. */
export type EcheanceAnnonce = { genre: 'date'; date: string } | { genre: 'delai'; jours: number } | { genre: 'inconnue' };

/**
 * Une date calendaire n'est annoncée que si le serveur l'a donnée. Délai relatif et présentation
 * pas encore enregistrée : le délai seul, jamais une date supposée depuis l'heure de l'appareil ou
 * du chargement (chargée avant minuit à Dakar, vue après, elle aurait annoncé la veille).
 */
export function echeanceAnnonce(a: AnnonceAffichee): EcheanceAnnonce {
  if (a.date_effet) return { genre: 'date', date: a.date_effet };
  if (a.delai_jours !== null && a.delai_jours !== undefined) return { genre: 'delai', jours: a.delai_jours };
  return { genre: 'inconnue' };
}

/** La date rendue par la note (présentation enregistrée) remplace l'échéance affichée. */
export function avecDateConfirmee(a: AnnonceAffichee, date: string | null): AnnonceAffichee {
  return date ? { ...a, date_effet: date } : a;
}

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

export type ResultatNote = 'ok' | 'definitive' | 'reessayer';

/**
 * Envoie les notes en attente, une à une, dans l'ordre (revue Codex R33-1, 06/11/2026). La file est
 * **relue à chaque tour** : une note ajoutée pendant un envoi (« fermée » pendant que « présentée »
 * part, ou la note d'un nouveau compte pendant la fin de l'envoi de l'ancien) part à la suite, sans
 * second appel. Seules les notes du compte courant partent. Sur une erreur réseau, on s'arrête
 * (reprise au retour du réseau ou au premier plan) ; si la note en échec n'est plus au compte
 * courant, elle est abandonnée et la suite continue. Chaque tour retire une note : pas de boucle sans
 * fin. L'appelant garantit qu'un seul envoi tourne à la fois.
 */
export async function viderFile(o: {
  lire: () => readonly NoteAnnonce[];
  ecrire: (file: NoteAnnonce[]) => void;
  compte: () => string | null;
  noter: (note: NoteAnnonce) => Promise<ResultatNote>;
}): Promise<void> {
  for (;;) {
    const file = notesDuCompte(o.lire(), o.compte());
    o.ecrire(file);
    const note = file[0];
    if (!note) return;
    const resultat = await o.noter(note);
    if (resultat === 'reessayer' && note.profil === o.compte()) return;
    o.ecrire(o.lire().filter((n) => n !== note));
  }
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
