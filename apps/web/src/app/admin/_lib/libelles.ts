import type { Outils } from '@/lib/outils';

/**
 * Libellés de l'administration. Les clés (rôles, permissions, actions du
 * journal) viennent de la base ; leur texte vit ici, traduisible.
 */
export function libelleRole(o: Outils, cle: string): string {
  const { t } = o;
  return (
    {
      super_admin: t('Super Admin'),
      admin: t('Admin'),
      moderation: t('Modération'),
      support: t('Support'),
      finance: t('Finance'),
      operations: t('Opérations'),
    }[cle] ?? cle
  );
}

export function libellePermission(o: Outils, cle: string): string {
  const { t } = o;
  return (
    {
      'dashboard.read': t('Voir le tableau de bord'),
      'analytics.read': t('Voir les statistiques'),
      'users.read': t('Voir les utilisateurs'),
      'users.write': t('Suspendre, bloquer, réactiver un utilisateur'),
      'providers.read': t('Voir les prestataires et leurs dossiers'),
      'providers.validate': t('Valider ou refuser un dossier de vérification'),
      'providers.suspend': t('Suspendre, bloquer, réactiver un prestataire'),
      'bookings.read': t('Voir les réservations'),
      'bookings.manage': t('Annuler une réservation'),
      'payments.read': t('Voir les acomptes et paiements'),
      'payments.refund': t('Rembourser'),
      'catalog.read': t('Voir le catalogue'),
      'catalog.write': t('Modifier le catalogue'),
      'zones.write': t('Modifier les zones'),
      'reviews.read': t('Voir les avis'),
      'reviews.manage': t('Masquer ou restaurer un avis'),
      'moderation.read': t('Voir les signalements'),
      'moderation.manage': t('Traiter les signalements'),
      'disputes.read': t('Voir les litiges'),
      'disputes.manage': t('Traiter les litiges'),
      'notifications.read': t('Superviser les notifications'),
      'privacy.read': t('Voir les demandes relatives aux données'),
      'privacy.manage': t('Traiter les demandes relatives aux données'),
      'security.read': t('Voir la sécurité et les sessions'),
      'sessions.revoke': t('Révoquer les sessions d’un compte'),
      'audit.read': t('Consulter le journal d’audit'),
      'exports.run': t('Exporter des données'),
      'admins.manage': t('Gérer l’équipe et ses rôles'),
      'settings.read': t('Voir les paramètres'),
      'settings.write': t('Modifier les paramètres'),
    }[cle] ?? cle
  );
}

export function libelleAction(o: Outils, cle: string): string {
  const { t } = o;
  return (
    {
      'prestataire.valider': t('Prestataire validé'),
      'prestataire.demander_correction': t('Correction demandée au prestataire'),
      'compte.suspendre': t('Compte suspendu'),
      'compte.reactiver': t('Compte réactivé'),
      'compte.bloquer': t('Compte bloqué'),
      'compte.debloquer': t('Compte débloqué'),
      'contact.consulter': t('Téléphone consulté'),
      'document.consulter': t('Pièce de vérification consultée'),
      'reservation.annuler': t('Réservation annulée par l’équipe'),
      'equipe.ajouter': t('Membre ajouté à l’équipe'),
      'equipe.changer_role': t('Rôle modifié'),
      'equipe.retirer': t('Membre retiré de l’équipe'),
    }[cle] ?? cle
  );
}

export function libelleStatutCompte(o: Outils, statut: string): string {
  const { t } = o;
  return ({ actif: t('Actif'), suspendu: t('Suspendu'), bloque: t('Bloqué') }[statut] ?? statut);
}

export function libelleVerification(o: Outils, statut: string | null): string {
  const { t } = o;
  if (!statut) return t('Aucun dossier');
  return (
    { brouillon: t('Dossier en préparation'), soumise: t('À examiner'), validee: t('Validé'), refusee: t('Correction demandée') }[
      statut
    ] ?? statut
  );
}

export function libelleRoleMarche(o: Outils, role: string): string {
  const { t } = o;
  return ({ client: t('Client'), prestataire: t('Prestataire'), admin: t('Équipe Presta Konnect') }[role] ?? role);
}

export function libellePiece(o: Outils, type: string): string {
  const { t } = o;
  return (
    {
      identite_recto: t('Pièce d’identité (recto)'),
      identite_verso: t('Pièce d’identité (verso)'),
      selfie: t('Photo du visage'),
      registre: t('Registre ou attestation'),
      realisation: t('Réalisation'),
    }[type] ?? type
  );
}

export function libelleResultat(o: Outils, resultat: string): string {
  const { t } = o;
  return ({ succes: t('Succès'), refus: t('Refusé'), echec: t('Échec') }[resultat] ?? resultat);
}

/** Pourcentage lisible d'un taux 0–1, ou « — ». */
export function pourcent(o: Outils, taux: number | null | undefined): string {
  if (taux === null || taux === undefined) return '—';
  return new Intl.NumberFormat(o.locale, { style: 'percent', maximumFractionDigits: 1 }).format(taux);
}

export function nombre(o: Outils, n: number | null | undefined): string {
  if (n === null || n === undefined) return '—';
  return new Intl.NumberFormat(o.locale).format(n);
}
