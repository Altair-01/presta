import type { NavigatorScreenParams } from '@react-navigation/native';

/** Couche racine : les quatre onglets, sous la tab bar flottante. */
export type OngletsParamList = {
  Decouvrir: undefined;
  Reservations: undefined;
  Messages: undefined;
  Profil: undefined;
};

/**
 * Pile au-dessus des onglets : les écrans profonds masquent la tab bar, qui
 * n'appartient qu'à la couche racine.
 */
export type RootStackParamList = {
  Onglets: NavigatorScreenParams<OngletsParamList>;
  Familles: undefined;
  Resultats:
    | {
        terme?: string;
        zone?: string;
        region?: string | null;
        jour?: string | null;
        budget_max?: number;
        note_min?: number;
        dispo_seulement?: boolean;
        urgence?: boolean;
      }
    | undefined;
  Metiers: { familleId: string; titre: string };
  Prestataires: { metierId: string; titre: string };
  Fiche: { prestataireId: string };
  /** `date` : jour choisi sur la fiche (« Prochaines dates »), déjà sélectionné. */
  /** `depuis` : « Réserver à nouveau » à partir d'une réservation passée du client (P1-4). */
  Demande: { prestataireId: string; prestationId?: string; date?: string; depuis?: string };
  MaFiche: undefined;
  MesDisponibilites: undefined;
  Statistiques: undefined;
  MesPrestations: undefined;
  Prestation: { prestationId?: string };
  // Une conversation, ou une réservation (notification, liste des réservations)
  // dont on retrouve la conversation.
  Fil: { conversationId: string } | { reservationId: string };
  Devis: { reservationId: string };
  Verification: undefined;
  Favoris: undefined;
  Verifications: undefined;
  SecondFacteur: { etat: 'a_configurer' | 'a_verifier' } | undefined;
  ExamenVerification: { prestataireId: string };
  Avis: { reservationId: string };
  Litiges: undefined;
  // Ouvrir un litige sur une réservation, ou consulter un litige existant.
  Litige: { reservationId: string } | { litigeId: string };
  Notifications: undefined;
  ReglagesNotifications: undefined;
  Appareils: undefined;
  Blocages: undefined;
  Reglages: undefined;
  Adresse: undefined;
  ModifierProfil: undefined;
  Telephone: undefined;
  MesDonnees: undefined;
  /** `adresse` : celle tapée sur la connexion, si c'en est une. */
  MotDePasseOublie: { adresse?: string } | undefined;
  NouveauMotDePasse: undefined;
  /** `versAccueil` : une fois connecté, ouvrir l'accueil plutôt que revenir en arrière. */
  Auth: { mode?: 'connexion' | 'inscription'; versAccueil?: boolean } | undefined;
};
