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
      'equipe.retirer_facteur': t('Second facteur retiré'),
      'signalement.consulter': t('Signalement consulté'),
      'signalement.ouvert': t('Signalement rouvert'),
      'signalement.en_cours': t('Signalement pris en charge'),
      'signalement.traite': t('Signalement traité'),
      'signalement.rejete': t('Signalement rejeté'),
      'avis.masquer': t('Avis masqué'),
      'avis.restaurer': t('Avis restauré'),
      'catalogue.creer': t('Catégorie créée'),
      'catalogue.modifier': t('Catégorie modifiée'),
      'catalogue.activer': t('Catégorie activée'),
      'catalogue.desactiver': t('Catégorie désactivée'),
      'prestation.activer': t('Prestation réactivée'),
      'prestation.desactiver': t('Prestation désactivée'),
      'zone.activer': t('Région activée'),
      'zone.desactiver': t('Région désactivée'),
      'litige.message': t('Message de l’équipe dans un litige'),
      'litige.note_interne': t('Note interne sur un litige'),
      'litige.en_examen': t('Litige mis en examen'),
      'litige.attente_infos': t('Informations demandées (litige)'),
      'litige.resolu': t('Litige résolu'),
      'litige.rejete': t('Litige rejeté'),
      'litige.clos': t('Litige clos'),
      'donnees.consigner': t('Demande sur les données consignée'),
      'donnees.en_cours': t('Demande sur les données prise en charge'),
      'donnees.traitee': t('Demande sur les données traitée'),
      'donnees.refusee': t('Demande sur les données refusée'),
      'donnees.exporter': t('Données personnelles exportées'),
      'sessions.revoquer': t('Sessions révoquées'),
      'parametre.modifier': t('Paramètre modifié'),
      'export.utilisateurs': t('Export des utilisateurs'),
      'export.prestataires': t('Export des prestataires'),
      'export.reservations': t('Export des réservations'),
      'export.journal': t('Export du journal'),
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

export function libelleMotif(o: Outils, motif: string): string {
  const { t } = o;
  return (
    {
      arnaque: t('Arnaque ou tentative de fraude'),
      harcelement: t('Harcèlement, menaces ou insultes'),
      contenu_inapproprie: t('Contenu inapproprié'),
      faux_profil: t('Faux profil ou usurpation'),
      spam: t('Publicité ou spam'),
      autre: t('Autre'),
    }[motif] ?? motif
  );
}

export function libelleGravite(o: Outils, gravite: string): string {
  const { t } = o;
  return ({ faible: t('Faible'), moyenne: t('Moyenne'), haute: t('Haute'), critique: t('Critique') }[gravite] ?? gravite);
}

export function libelleStatutSignalement(o: Outils, statut: string): string {
  const { t } = o;
  return ({ ouvert: t('Ouvert'), en_cours: t('En cours'), traite: t('Traité'), rejete: t('Rejeté') }[statut] ?? statut);
}

export function libelleCible(o: Outils, type: string): string {
  const { t } = o;
  return ({ prestataire: t('Fiche'), avis: t('Avis'), message: t('Message'), profil: t('Personne') }[type] ?? type);
}

export function libelleTypeNotification(o: Outils, type: string): string {
  const { t } = o;
  return (
    {
      nouvelle_demande: t('Nouvelle demande'),
      reservation_confirmee: t('Réservation confirmée'),
      reservation_refusee: t('Réservation refusée'),
      demande_sans_reponse: t('Demande sans réponse'),
      prestation_terminee: t('Prestation terminée'),
      reservation_annulee: t('Réservation annulée'),
      demande_expiree: t('Demande expirée'),
      report: t('Report proposé'),
    }[type] ?? type
  );
}

export function libelleEnvoi(o: Outils, statut: string): string {
  const { t } = o;
  return ({ envoye: t('Envoyé, en attente'), accepte: t('Accepté'), partiel: t('Partiel'), erreur: t('Erreur'), inconnu: t('Inconnu') }[statut] ?? statut);
}

export function libelleOrigine(o: Outils, origine: string): string {
  const { t } = o;
  return ({ notification: t('Notification'), message: t('Message'), systeme: t('Système') }[origine] ?? origine);
}
