import { z } from 'zod';

/**
 * Schémas de validation partagés front/back.
 *
 * Ils décrivent ce qu'un utilisateur saisit, pas ce que la base stocke : les
 * contraintes reprennent celles des migrations (bornes des notes, valeurs de
 * statut, rôles autorisés) pour qu'une saisie refusée ici le soit aussi en
 * base, et inversement.
 */

const JOUR = /^\d{4}-\d{2}-\d{2}$/;

const jour = z
  .string()
  .regex(JOUR, 'Date attendue au format AAAA-MM-JJ');

/** Une date d'événement ne peut pas être dans le passé. */
const jourNonPasse = jour.refine(
  (valeur) => valeur >= new Date().toISOString().slice(0, 10),
  'Cette date est déjà passée',
);

export const roleInscription = z.enum(['client', 'prestataire']);

export const connexion = z.object({
  email: z.string().trim().email('Adresse e-mail invalide'),
  password: z.string().min(8, 'Mot de passe : 8 caractères minimum'),
});

export const inscription = connexion.extend({
  nom_complet: z
    .string()
    .trim()
    .min(2, 'Indiquez votre nom')
    .max(120, 'Nom trop long'),
  role: roleInscription,
});

export const profilPrestataire = z.object({
  nom_entreprise: z
    .string()
    .trim()
    .min(2, 'Le nom doit faire au moins 2 caractères')
    .max(120, 'Le nom est trop long'),
  description: z.string().trim().max(2000, 'Description trop longue').optional(),
  ville: z.string().trim().max(80).optional(),
  quartier: z.string().trim().max(80).optional(),
  // Montant indicatif affiché sur la fiche. Le montant réellement dû est
  // toujours recalculé côté serveur au moment du paiement.
  a_partir_de_fcfa: z
    .number()
    .int('Montant en francs entiers')
    .min(0, 'Montant invalide')
    .max(100_000_000, 'Montant invalide')
    .optional(),
  zones_intervention: z.array(z.string().trim().min(1)).max(30).default([]),
});

export const disponibilite = z.object({
  date: jour,
  disponible: z.boolean(),
  note: z.string().trim().max(280).optional(),
});

export const demandeReservation = z.object({
  prestataire_id: z.string().uuid(),
  date_evenement: jourNonPasse,
  message: z.string().trim().max(2000, 'Message trop long').optional(),
});

export const nouvelAvis = z.object({
  reservation_id: z.string().uuid(),
  note: z
    .number()
    .int()
    .min(1, 'Note comprise entre 1 et 5')
    .max(5, 'Note comprise entre 1 et 5'),
  commentaire: z.string().trim().max(2000, 'Commentaire trop long').optional(),
});

export const nouveauMessage = z.object({
  reservation_id: z.string().uuid(),
  contenu: z
    .string()
    .trim()
    .min(1, 'Message vide')
    .max(2000, 'Message trop long (2 000 caractères maximum)'),
});

export const filtresRecherche = z.object({
  categorie_id: z.string().uuid().optional(),
  quartier: z.string().trim().max(80).optional(),
  budget_max_fcfa: z.number().int().min(0).optional(),
  note_min: z.number().min(1).max(5).optional(),
  date: jourNonPasse.optional(),
});

export type Connexion = z.infer<typeof connexion>;
export type Inscription = z.infer<typeof inscription>;
export type RoleInscription = z.infer<typeof roleInscription>;
export type ProfilPrestataire = z.infer<typeof profilPrestataire>;
export type Disponibilite = z.infer<typeof disponibilite>;
export type DemandeReservation = z.infer<typeof demandeReservation>;
export type NouvelAvis = z.infer<typeof nouvelAvis>;
export type NouveauMessage = z.infer<typeof nouveauMessage>;
export type FiltresRecherche = z.infer<typeof filtresRecherche>;
