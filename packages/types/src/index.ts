import type { Database } from './database';

export type { Database, Json } from './database';

type Tables = Database['public']['Tables'];
type Views = Database['public']['Views'];

/** Ligne telle qu'elle est lue en base. */
export type Profil = Omit<Tables['profils']['Row'], 'role'> & { role: RoleProfil };
export type Categorie = Tables['categories']['Row'];
export type Prestataire = Tables['prestataires']['Row'];
export type Disponibilite = Tables['disponibilites']['Row'];
export type Reservation = Omit<
  Tables['reservations']['Row'],
  'statut' | 'acompte_statut' | 'type_creneau' | 'etat_prestation' | 'etat_cloture' | 'declaree_par' | 'validation_methode'
> & {
  statut: StatutReservation;
  acompte_statut: StatutAcompte;
  type_creneau: TypeCreneau;
  etat_prestation: EtatPrestation;
  etat_cloture: EtatCloture;
  declaree_par: 'prestataire' | 'systeme' | null;
  validation_methode: 'explicite' | 'tacite' | 'equipe' | 'reprise' | null;
};

/** Clôture d'une réservation (docs/cloture/analyse.md) : états posés par le serveur seul. */
export type EtatPrestation = 'a_venir' | 'declaree_terminee' | 'contestee' | 'validee' | 'annulee';
export type EtatCloture =
  | 'ouverte'
  | 'en_attente'
  | 'contestee'
  | 'cloturee'
  | 'cloturee_avec_litige'
  | 'cloturee_par_equipe'
  | 'annulee';
/** Ce qui manque pour clôturer (peut_cloturer). */
export type RaisonNonCloture =
  | 'DEJA_CLOTUREE'
  | 'RESERVATION_ANNULEE'
  | 'RESERVATION_NON_CONFIRMEE'
  | 'PRESTATION_NON_DECLAREE'
  | 'VALIDATION_CLIENT_REQUISE'
  | 'CONTESTATION_EN_COURS'
  | 'LITIGE_ACTIF';
export type Avis = Tables['avis']['Row'];
export type Message = Omit<Tables['messages']['Row'], 'type' | 'media_type'> & {
  type: TypeMessage;
  media_type: TypeMedia | null;
};
export type DisponibiliteHebdo = Tables['disponibilites_hebdo']['Row'];

/** Un jour du calendrier d'un prestataire ; plages en minutes depuis minuit. */
export type JourCalendrier = {
  jour: string;
  etat: 'passe' | 'ferme' | 'pris' | 'libre';
  ouvertures: [number, number][];
  occupations: [number, number][];
  /**
   * Horaires publiés ce jour-là (semaine type ou exception). Sans eux, un jour « libre » n'est
   * qu'une disponibilité supposée : on l'affiche « À confirmer », jamais « Libre » (27/10/2026).
   */
  horaires_publies: boolean;
};
export type TypeNotification =
  | 'nouvelle_demande'
  | 'reservation_confirmee'
  | 'reservation_refusee'
  | 'demande_sans_reponse'
  | 'prestation_terminee'
  | 'reservation_annulee'
  | 'litige'
  | 'rappel'
  | 'prestation_declaree'
  | 'validation_rappel'
  | 'securite'
  | 'report'
  | 'demande_expiree'
  // Annonce d'une nouvelle version des textes (06/11/2026) : sans réservation, sans push.
  | 'annonce';

/** Annonce de nouvelle version des textes, telle que la rend `mon_annonce_conditions()`. */
export type AnnonceConditions = Database['public']['Functions']['mon_annonce_conditions']['Returns'][number];
export type Notification = Omit<Tables['notifications']['Row'], 'type'> & { type: TypeNotification };

/** Avis publics : prénom et initiales de l'auteur, jamais son nom complet. */
export type AvisPublic = Views['avis_publics']['Row'];

/** Note moyenne et nombre d'avis, calculés par la vue. */
export type PrestataireNotes = Views['prestataires_notes']['Row'];

/** Charge utile d'insertion, champs à valeur par défaut optionnels. */
export type NouveauPrestataire = Tables['prestataires']['Insert'];
export type NouvelleDisponibilite = Tables['disponibilites']['Insert'];
export type Conversation = Tables['conversations']['Row'];

/** Dossier de vérification : brouillon, soumis à l'équipe, puis validé ou refusé. */
export type StatutVerification = 'brouillon' | 'soumise' | 'validee' | 'refusee';
export type TypePiece = 'identite_recto' | 'identite_verso' | 'selfie' | 'registre' | 'realisation';
export type Verification = Omit<Tables['verifications']['Row'], 'statut'> & { statut: StatutVerification };
export type PieceVerification = Omit<Tables['pieces_verification']['Row'], 'type'> & { type: TypePiece };

/** Un devis : envoyé, puis accepté, refusé, ou remplacé par un nouveau. */
export type StatutProposition = 'envoyee' | 'acceptee' | 'refusee' | 'remplacee';
export type LigneDevis = { libelle: string; montant_fcfa: number };
export type Proposition = Omit<Tables['propositions']['Row'], 'statut' | 'lignes'> & {
  statut: StatutProposition;
  lignes: LigneDevis[];
};

export type NouvelleReservation = Tables['reservations']['Insert'];
export type NouvelAvis = Tables['avis']['Insert'];

/**
 * Ces colonnes sont des `text` contraints par un `check` en base : le
 * générateur n'y voit que des chaînes. Unions déclarées ici, en miroir exact
 * des contraintes des migrations.
 */
export type RoleProfil = 'client' | 'prestataire' | 'admin';
export type StatutReservation = 'en_attente' | 'confirmee' | 'refusee' | 'annulee' | 'terminee' | 'expiree';
export type StatutAcompte = 'non_paye' | 'paye';
/** journee : une date · horaire : date + heure + durée · periode : plusieurs jours. */
export type TypeCreneau = 'journee' | 'horaire' | 'periode';
/**
 * « demande » : premier message du fil, écrit par le serveur à partir de la demande.
 * « proposition » : un devis, écrit par le serveur quand le prestataire l'envoie.
 */
export type TypeMessage = 'texte' | 'demande' | 'media' | 'proposition';
export type TypeMedia = 'image' | 'video' | 'document';

/**
 * Prestations. Voir docs/architecture-produit.md, sections 4 et 5.
 *
 * Mécanique : qui fixe le prix et la date. Forme : la forme du temps. Les sept
 * modèles de réservation du brief sont des combinaisons des deux.
 */
export type Mecanique = 'instantanee' | 'demande' | 'devis';
export type FormeTemps = 'creneau' | 'journee' | 'recurrence' | 'urgence' | 'delai';
export type ReglePrix = 'fixe' | 'unite' | 'heure' | 'fourchette' | 'devis';

/** Une question posée au client dans sa demande. */
export type TypeChamp = 'texte' | 'texte_long' | 'nombre' | 'choix' | 'date' | 'lieu' | 'photos' | 'oui_non';
export type ChampDemande = {
  cle: string;
  libelle: string;
  type: TypeChamp;
  requis: boolean;
  choix?: string[];
  aide?: string;
};

/** Ce qu'une prestation d'un métier est par défaut. */
export type GabaritMetier = {
  mecanique: Mecanique;
  forme: FormeTemps;
  regle_prix: ReglePrix;
  accepte_urgence: boolean;
  unite: string | null;
  duree_minutes: number | null;
  champs: ChampDemande[];
  options: { libelle: string; prix_fcfa: number; quantite_max?: number }[];
};

export type OptionPrestation = Tables['prestation_options']['Row'];
export type Prestation = Omit<Tables['prestations']['Row'], 'mecanique' | 'forme' | 'regle_prix' | 'champs'> & {
  mecanique: Mecanique;
  forme: FormeTemps;
  regle_prix: ReglePrix;
  champs: ChampDemande[];
};
export type PrestationAvecOptions = Prestation & { prestation_options: OptionPrestation[] };

/**
 * Une catégorie sans parent est une famille de métiers ; sinon c'est un
 * métier rattaché à sa famille.
 */
export type FamilleAvecMetiers = Categorie & { metiers: Categorie[] };

/** Prestataire tel qu'affiché au catalogue, note comprise. */
export type PrestataireCatalogue = Prestataire & {
  categorie: Pick<Categorie, 'id' | 'key' | 'label'> | null;
  notes: PrestataireNotes | null;
};

/** Une réservation dans « Mon activité » (`mon_activite()`, 28/10/2026) : ni contact, ni adresse. */
export type LigneActivite = Pick<
  Reservation,
  | 'id' | 'conversation_id' | 'statut' | 'date_evenement' | 'type_creneau' | 'heure_debut' | 'duree_heures' | 'date_fin'
  | 'prestation_titre' | 'prestation_mecanique' | 'urgence' | 'hors_calendrier' | 'serie_occurrences'
  | 'reponse_attendue_avant' | 'signalee_sans_reponse_le' | 'etat_prestation' | 'validation_echeance' | 'prix_convenu_fcfa'
> & { client: string; total_fcfa?: number; valable_jusqu_au?: string; litige_id?: string; litige_statut?: string };

export type BlocActivite = { nombre: number; elements: LigneActivite[] };

/** Tableau de bord du prestataire ; null pour qui n'a pas de fiche. */
export type MonActivite = Record<'a_repondre' | 'aujourdhui' | 'a_venir' | 'devis' | 'clotures' | 'litiges', BlocActivite>;

/** Statistiques du prestataire sur une période (`mes_statistiques()`, 28/10/2026). null : pas de donnée. */
export type MesStatistiques = {
  depuis: string;
  jusqua: string;
  demandes_recues: number;
  confirmees: number;
  refusees: number;
  taux_acceptation: number | null;
  delai_reponse_minutes: number | null;
  reponses_mesurees: number;
  terminees: number;
  clients_recurrents: number;
  avis: number;
  note_moyenne: number | null;
  montant_convenu_fcfa: number | null;
  sans_prix_convenu: number;
};
