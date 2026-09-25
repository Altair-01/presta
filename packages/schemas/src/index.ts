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

/**
 * Exigence de *création* d'un mot de passe, alignée sur le serveur Auth
 * (`password_requirements`) : la règle est annoncée par le formulaire, pas
 * découverte au retour de l'API. Elle ne s'applique jamais à la connexion —
 * un compte plus ancien doit pouvoir se connecter avec ce qu'il a choisi.
 */
export const motDePasse = z
  .string()
  .min(8, 'Mot de passe : 8 caractères minimum')
  .regex(/[a-z]/, 'Ajoutez une minuscule')
  .regex(/[A-Z]/, 'Ajoutez une majuscule')
  .regex(/[0-9]/, 'Ajoutez un chiffre');

export const connexion = z.object({
  email: z.string().trim().pipe(z.email('Adresse e-mail invalide')),
  password: z.string().min(1, 'Saisissez votre mot de passe'),
});

export const inscription = connexion.extend({
  password: motDePasse,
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
  // Les URL sont produites par notre propre stockage ; la base refuse les autres.
  photos: z.array(z.url()).max(10).default([]),
});

/**
 * Création ou édition de la fiche : le métier est obligatoire. Identifiants en
 * z.guid() : z.uuid() refuse des valeurs que le type uuid de Postgres accepte.
 */
export const fichePrestataire = profilPrestataire.extend({
  category_id: z.guid('Choisissez votre métier'),
  // Code de la région (table regions) ; la ville et le quartier la précisent.
  region: z.string().trim().min(2, 'Choisissez votre région'),
});

export const disponibilite = z.object({
  date: jour,
  disponible: z.boolean(),
  note: z.string().trim().max(280).optional(),
});

const HEURE = /^([01]\d|2[0-3]):[0-5]\d$/;
const heure = z.string().regex(HEURE, 'Heure attendue au format HH:MM');
const minutes = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));

const detailsDemande = {
  prestataire_id: z.guid(),
  date_evenement: jourNonPasse,
  lieu: z.string().trim().max(200, 'Lieu trop long').optional(),
  nb_personnes: z.number().int().min(1, 'Au moins une personne').max(10000).optional(),
  message: z.string().trim().max(2000, 'Message trop long').optional(),
};

/**
 * Demande de réservation, sous l'une des trois formes de créneau. Mêmes
 * règles que la contrainte reservations_creneau_coherent : une plage
 * horaire ne passe pas minuit, une période couvre au moins deux jours.
 */
export const demandeReservation = z
  .discriminatedUnion('type_creneau', [
    z.object({ ...detailsDemande, type_creneau: z.literal('journee') }),
    z.object({
      ...detailsDemande,
      type_creneau: z.literal('horaire'),
      heure_debut: heure,
      duree_heures: z.number().min(0.5, 'Durée minimale : 30 minutes').max(24),
    }),
    z.object({ ...detailsDemande, type_creneau: z.literal('periode'), date_fin: jour }),
  ])
  .superRefine((d, ctx) => {
    if (d.type_creneau === 'horaire' && minutes(d.heure_debut) + d.duree_heures * 60 > 24 * 60) {
      ctx.addIssue({
        code: 'custom',
        message: 'Le créneau doit se terminer avant minuit',
        path: ['duree_heures'],
      });
    }
    if (d.type_creneau === 'periode' && d.date_fin <= d.date_evenement) {
      ctx.addIssue({
        code: 'custom',
        message: 'La date de fin doit suivre la date de début',
        path: ['date_fin'],
      });
    }
  });

/** Une plage d'ouverture hebdomadaire (1 = lundi). */
export const plageHebdo = z
  .object({
    jour_semaine: z.number().int().min(1).max(7),
    heure_debut: heure,
    heure_fin: heure,
  })
  .refine((p) => minutes(p.heure_fin) > minutes(p.heure_debut), {
    error: 'La fin doit suivre le début',
    path: ['heure_fin'],
  });

export const nouvelAvis = z.object({
  reservation_id: z.guid(),
  note: z
    .number()
    .int()
    .min(1, 'Note comprise entre 1 et 5')
    .max(5, 'Note comprise entre 1 et 5'),
  commentaire: z.string().trim().max(2000, 'Commentaire trop long').optional(),
});

export const nouveauMessage = z.object({
  conversation_id: z.guid(),
  contenu: z
    .string()
    .trim()
    .min(1, 'Message vide')
    .max(2000, 'Message trop long (2 000 caractères maximum)'),
});

export const filtresRecherche = z.object({
  categorie_id: z.guid().optional(),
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
export type PlageHebdo = z.infer<typeof plageHebdo>;
export type FiltresRecherche = z.infer<typeof filtresRecherche>;

// ---------------------------------------------------------------------------
// Prestations — en miroir exact des contraintes de la migration
// 20260925100000_prestations.sql.
// ---------------------------------------------------------------------------
const montant = z.number().int('Montant entier attendu').min(0, 'Montant positif attendu').max(100_000_000, 'Montant trop élevé');

export const optionPrestation = z.object({
  libelle: z.string().trim().min(2, 'Nom de l’option trop court').max(60, 'Nom de l’option trop long'),
  prix_fcfa: montant,
  duree_minutes: z.number().int().min(0).max(1440).default(0),
  quantite_max: z.number().int().min(1).max(99).default(1),
});

export const prestation = z
  .object({
    titre: z.string().trim().min(2, 'Donnez un titre à la prestation').max(80, 'Titre trop long'),
    description: z.string().trim().max(1000, 'Description trop longue').optional(),
    mecanique: z.enum(['instantanee', 'demande', 'devis']),
    forme: z.enum(['creneau', 'journee', 'recurrence', 'urgence', 'delai']),
    accepte_urgence: z.boolean(),
    accepte_recurrence: z.boolean(),
    regle_prix: z.enum(['fixe', 'unite', 'heure', 'fourchette', 'devis']),
    prix_fcfa: montant.optional(),
    prix_max_fcfa: montant.optional(),
    unite: z.string().trim().min(1).max(30, 'Unité trop longue').optional(),
    duree_minutes: z.number().int().min(5, 'Au moins cinq minutes').max(43200).optional(),
    actif: z.boolean(),
  })
  .superRefine((p, ctx) => {
    const manque = (message: string, chemin: string) =>
      ctx.addIssue({ code: 'custom', message, path: [chemin] });

    if (p.regle_prix !== 'devis' && p.prix_fcfa === undefined) manque('Indiquez un prix', 'prix_fcfa');
    if (p.regle_prix === 'unite' && !p.unite) manque('Précisez l’unité : par personne, par article…', 'unite');
    if (p.regle_prix === 'fourchette') {
      if (p.prix_max_fcfa === undefined) manque('Indiquez le prix le plus haut', 'prix_max_fcfa');
      else if (p.prix_fcfa !== undefined && p.prix_max_fcfa < p.prix_fcfa)
        manque('Le prix le plus haut doit dépasser le plus bas', 'prix_max_fcfa');
    }
    // Un rendez-vous sans durée ne peut pas se placer dans un calendrier.
    if (p.forme === 'creneau' && p.duree_minutes === undefined) manque('Indiquez la durée du rendez-vous', 'duree_minutes');
  });
