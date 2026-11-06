import { z } from 'zod';

// Pas de compilation à la volée : pour l'activer, Zod teste `new Function`, que
// la politique de sécurité du site interdit (pas de `unsafe-eval`). Le test
// est rattrapé, mais le navigateur le signale dans la console à chaque page.
// Réglage global, posé avant tout schéma : il vaut aussi pour l'application.
z.config({ jitless: true });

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

/** Le nom de la personne, tel que l'autre partie le lit ; même borne qu'en base. */
export const nomComplet = z.string().trim().min(2, 'Indiquez votre nom').max(120, 'Nom trop long');

/**
 * Numéro de portable, rendu au format international (« +221771234567 »). Un numéro sénégalais
 * s'écrit avec ou sans indicatif (« 77 123 45 67 ») ; un numéro étranger, avec « + » ou « 00 ».
 */
export function normaliserTelephone(brut: string): string {
  let n = brut.replace(/[\s.\-()]/g, '');
  if (n.startsWith('00')) n = `+${n.slice(2)}`;
  if (/^7\d{8}$/.test(n)) n = `+221${n}`;
  if (/^221\d{9}$/.test(n)) n = `+${n}`;
  return n;
}

export const telephonePortable = z
  .string()
  .trim()
  .min(1, 'Indiquez votre numéro de portable')
  .transform(normaliserTelephone)
  .refine(
    (n) => /^\+221(70|71|75|76|77|78)\d{7}$/.test(n) || (/^\+\d{8,15}$/.test(n) && !n.startsWith('+221')),
    'Numéro de portable invalide',
  );

/**
 * Connexion par e-mail ou par numéro de portable (17/10/2026) : un seul champ. Une saisie avec
 * « @ » est une adresse ; sinon un numéro (sénégalais sans indicatif, ou international).
 */
export const connexionIdentifiant = z
  .object({
    identifiant: z.string().trim().min(1, 'Saisissez votre e-mail ou votre numéro'),
    password: z.string().min(1, 'Saisissez votre mot de passe'),
  })
  .transform((v, ctx) => {
    if (v.identifiant.includes('@')) {
      const email = z.email().safeParse(v.identifiant);
      if (email.success) return { mode: 'email' as const, email: email.data, password: v.password };
      ctx.addIssue({ code: 'custom', path: ['identifiant'], message: 'Adresse e-mail invalide' });
      return z.NEVER;
    }
    const telephone = telephonePortable.safeParse(v.identifiant);
    if (telephone.success) return { mode: 'telephone' as const, telephone: telephone.data, password: v.password };
    ctx.addIssue({ code: 'custom', path: ['identifiant'], message: 'E-mail ou numéro de portable invalide' });
    return z.NEVER;
  });

export const inscription = connexion.extend({
  password: motDePasse,
  nom_complet: nomComplet,
  role: roleInscription,
  telephone: telephonePortable,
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
  // Métier absent du catalogue, avec « Autre métier » (même borne qu'en base).
  metier_libre: z.string().trim().min(2, 'Nommez votre métier').max(60, 'Nom de métier trop long').optional(),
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

// ---------------------------------------------------------------------------
// Signalements et litiges — en miroir des migrations
// 20261002100000_admin_lot2.sql et 20261003100000_admin_lot3.sql.
// ---------------------------------------------------------------------------
export const MOTIFS_SIGNALEMENT = ['arnaque', 'harcelement', 'contenu_inapproprie', 'faux_profil', 'spam', 'autre'] as const;
export const MOTIFS_LITIGE = ['prestation_non_realisee', 'qualite', 'retard', 'annulation', 'paiement', 'comportement', 'autre'] as const;

export const signalement = z.object({
  cible_type: z.enum(['prestataire', 'avis', 'message', 'profil'], { error: 'Cet élément n’est plus disponible.' }),
  cible_id: z.guid('Cet élément n’est plus disponible.'),
  motif: z.enum(MOTIFS_SIGNALEMENT, { error: 'Choisissez un motif.' }),
  details: z.string().trim().max(2000, 'Précisions trop longues (2 000 caractères maximum)').optional(),
});

export const nouveauLitige = z.object({
  reservation: z.guid('Réservation introuvable.'),
  motif: z.enum(MOTIFS_LITIGE, { error: 'Choisissez un motif.' }),
  description: z
    .string()
    .trim()
    .min(10, 'Décrivez le problème en quelques phrases (10 caractères au moins).')
    .max(4000, 'Description trop longue (4 000 caractères maximum)'),
});

/** Un message du fil d'un litige, d'une partie comme de l'équipe. */
export const messageLitige = z
  .string()
  .trim()
  .min(1, 'Message vide')
  .max(4000, 'Message trop long (4 000 caractères maximum)');

export const reponseLitige = z.object({
  litige: z.guid('Litige introuvable'),
  contenu: messageLitige,
});

export type Signalement = z.infer<typeof signalement>;
export type NouveauLitige = z.infer<typeof nouveauLitige>;

// ---------------------------------------------------------------------------
// Espace administrateur. Les fonctions admin_* refont chaque contrôle en
// base ; ces schémas donnent le bon message avant l'aller-retour.
// ---------------------------------------------------------------------------
export const ROLES_EQUIPE = ['super_admin', 'admin', 'moderation', 'support', 'finance', 'operations'] as const;
export const TYPES_DEMANDE_DONNEES = ['acces', 'export', 'rectification', 'suppression', 'opposition', 'autre'] as const;

const courriel = z.string().trim().max(254, 'Adresse e-mail invalide').pipe(z.email('Adresse e-mail invalide'));

/** Nouvelle adresse e-mail du compte (ANO-042), confirmée sur l'ancienne et la nouvelle. */
export const nouvelleAdresse = z.object({ email: courriel });

/** Raison d'une action sensible, conservée au journal d'audit. */
export const raisonAdmin = z
  .string()
  .trim()
  .min(5, 'Indiquez une raison (5 caractères au moins) : elle est conservée au journal.')
  .max(1000, 'Raison trop longue (1 000 caractères maximum)');

export const raisonFacultative = z.string().trim().max(1000, 'Raison trop longue (1 000 caractères maximum)');

export const membreEquipe = z.object({
  email: courriel,
  role: z.enum(ROLES_EQUIPE, { error: 'Rôle inconnu' }),
});

export const demandeDonnees = z.object({
  email: courriel,
  type: z.enum(TYPES_DEMANDE_DONNEES, { error: 'Type inconnu' }),
  details: z.string().trim().max(4000, 'Précisions trop longues (4 000 caractères maximum)').optional(),
});

/** Famille ou métier du catalogue. */
export const categorieCatalogue = z.object({
  label: z.string().trim().min(2, 'Indiquez un libellé.').max(80, 'Libellé trop long'),
  hint: z.string().trim().max(160, 'Description trop longue').optional(),
  ordre: z.number({ error: 'Nombre entier attendu' }).int('Nombre entier attendu').min(0, 'Nombre entier attendu').max(100_000, 'Nombre entier attendu').optional(),
});

/** Remboursement proposé dans une décision de litige : consigné, jamais payé par la plateforme. */
export const remboursementPropose = montant;

/** Valeur d'un paramètre : un entier, dans les bornes fixées en base. */
export function valeurParametre(minimum: number | null, maximum: number | null) {
  let valeur = z.number({ error: 'Valeur hors limites.' }).int('Valeur hors limites.');
  if (minimum !== null) valeur = valeur.min(minimum, 'Valeur hors limites.');
  if (maximum !== null) valeur = valeur.max(maximum, 'Valeur hors limites.');
  return valeur;
}

// ---------------------------------------------------------------------------
// Coordonnées publiques, affichées sur le site et dans l'application.
// ---------------------------------------------------------------------------
/** Adresse de contact de l'équipe (messagerie IONOS du domaine prestakonnect.com). */
export const ADRESSE_CONTACT = 'contact@prestakonnect.com';

/**
 * Ce qu'une session dit de son appareil, lu dans l'en-tête User-Agent : de quoi
 * le reconnaître dans « Appareils connectés » (« Safari sur iPhone »,
 * « Application sur Android »). Une session du site renouvelée par nos
 * serveurs ne garde plus le navigateur d'origine : elle reste « site ».
 */
export type Appareil = { genre: 'application' | 'navigateur' | 'site'; navigateur: string | null; systeme: string | null };

export function decrireAppareil(agent: string | null | undefined): Appareil {
  const ua = agent ?? '';
  const systeme = /iPhone/.test(ua)
    ? 'iPhone'
    : /iPad/.test(ua)
      ? 'iPad'
      : /Android|okhttp/i.test(ua)
        ? 'Android'
        : /CFNetwork|Darwin/.test(ua)
          ? 'iPhone'
          : /Macintosh|Mac OS X/.test(ua)
            ? 'Mac'
            : /Windows/.test(ua)
              ? 'Windows'
              : /Linux/.test(ua)
                ? 'Linux'
                : null;
  // Les applications parlent au serveur sans navigateur : CFNetwork (iOS), okhttp (Android), Expo.
  if (/CFNetwork|okhttp|Expo|Presta/i.test(ua) && !/Mozilla/.test(ua)) return { genre: 'application', navigateur: null, systeme };
  const navigateur = /Edg\//.test(ua)
    ? 'Edge'
    : /OPR\/|Opera/.test(ua)
      ? 'Opera'
      : /SamsungBrowser/.test(ua)
        ? 'Samsung Internet'
        : /Firefox\/|FxiOS/.test(ua)
          ? 'Firefox'
          : /Chrome\/|CriOS/.test(ua)
            ? 'Chrome'
            : /Safari\//.test(ua)
              ? 'Safari'
              : null;
  if (!navigateur) return { genre: 'site', navigateur: null, systeme: null };
  return { genre: 'navigateur', navigateur, systeme };
}

/** Le site public : textes juridiques, fiches partagées. */
export const ADRESSE_SITE_PUBLIC = 'https://prestakonnect.com';

/**
 * Version des conditions d'utilisation et de la politique de confidentialité
 * présentées à l'inscription, gardée avec le profil comme preuve de
 * l'acceptation. Suit docs/legal (scripts/juridique.mjs le vérifie).
 */
export const VERSION_CONDITIONS = '0.5';

/**
 * Nom d'un client tel que le voit un prestataire : son nom, sinon « Client
 * #XXXX » (début de son identifiant). Même règle que les notifications du
 * serveur (`nom_client`) : la notification et la conversation se répondent.
 */
export function nomClient(nom: string | null | undefined, id: string | null | undefined, libelle = 'Client'): string {
  const propre = nom?.trim();
  if (propre) return propre;
  return id ? `${libelle} #${id.slice(0, 4).toUpperCase()}` : libelle;
}

export * from './profil';
export * from './reservations';
export * from './historique';
export * from './reports';
export * from './reprise';
export * from './statistiques';
export * from './annonce';
export { adresseTexteJuridique, langueTexteJuridique, VERSION_PRECEDENTE, type TexteArchive, type TexteJuridique } from './juridique';
