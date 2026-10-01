# Matrice des fonctionnalités réellement présentes (phase 1 de l'audit).
# Chaque ligne a été vérifiée dans le code (page, écran, fonction SQL ou table).
import csv, pathlib, sys

COLONNES = ['ID', 'Module', 'Rôle', 'Plateforme', 'Route / écran', 'Endpoint', 'Précondition',
            'Données', 'Résultat attendu', 'Dépendances', 'Criticité']

W, M, WM = 'Web', 'Mobile', 'Web + Mobile'
L = []
def f(module, role, plateforme, route, endpoint, precondition, donnees, attendu, dependances, criticite):
    L.append([module, role, plateforme, route, endpoint, precondition, donnees, attendu, dependances, criticite])

# ─── Compte et session ────────────────────────────────────────────────────
f('Compte', 'Visiteur', WM, '/inscription · Auth', 'GoTrue signUp', 'Aucune', 'Nom, e-mail, mot de passe, rôle, version des conditions', 'Compte créé, profil et acceptation des conditions écrits par le serveur', 'GoTrue, déclencheur profils', 'Critique')
f('Compte', 'Visiteur', WM, '/connexion · Auth', 'GoTrue signInWithPassword ; action ouvrirSession', 'Compte actif', 'E-mail, mot de passe', 'Session ouverte (cookies HttpOnly sur le web, trousseau sur mobile)', 'GoTrue', 'Critique')
f('Compte', 'Tous connectés', WM, 'En-tête · Profil', 'action fermerSession ; GoTrue signOut', 'Session', '—', 'Session révoquée, cookies effacés, jeton push retiré', 'GoTrue', 'Haute')
f('Compte', 'Visiteur', WM, '/mot-de-passe-oublie · MotDePasseOublie', 'action demanderReinitialisation ; resetPasswordForEmail (PKCE)', 'Aucune', 'E-mail', 'Même réponse que le compte existe ou non ; lien PKCE utilisable sur cet appareil seulement', 'GoTrue, SMTP Resend', 'Haute')
f('Compte', 'Tous connectés', WM, '/nouveau-mot-de-passe · NouveauMotDePasse', 'action changerMotDePasse ; reauthenticate', 'Session ; code si session > 24 h', 'Nouveau mot de passe, code', 'Mot de passe changé, autres appareils déconnectés', 'GoTrue', 'Critique')
f('Compte', 'Tous connectés', W, '/auth/callback', 'exchangeCodeForSession', 'Lien e-mail valide', 'code PKCE', 'Session pour une réinitialisation ; erreur claire si lien expiré', 'GoTrue', 'Haute')
f('Compte', 'Tous connectés', WM, '/compte · Profil, Réglages', 'profils (update) ; profils_contact', 'Session', 'Nom, téléphone, langue', 'Seul son propre profil est modifiable ; rôle et statut non modifiables', 'RLS profils', 'Haute')
f('Compte', 'Tous connectés', WM, '/compte · Appareils', 'mes_sessions(), fermer_une_session()', 'Session', 'Sessions actives', 'Liste de ses sessions ; fermeture d\'une session', 'GoTrue sessions', 'Moyenne')
f('Compte', 'Tous connectés', WM, '/compte · Réglages', 'action supprimerMonCompte → Edge supprimer-compte', 'Pas de réservation en cours', 'Jeton de session', 'Compte effacé, ou anonymisé et banni si historique ; fichiers retirés', 'Edge Function, Storage, GoTrue admin', 'Critique')
f('Compte', 'Tous connectés', WM, 'Réglages → Langue', 'definir_langue()', 'Session (sinon cookie / stockage local)', 'fr | en', 'Interface et textes serveur (e-mails, push) dans la langue choisie', 'langues_profils', 'Basse')
f('Session', 'Tous connectés', W, 'Toutes pages', 'proxy.ts ; limites_session()', 'Session', 'Cookies presta-activite / presta-ouverture', 'Fermeture après inactivité (30 min équipe) ou durée maximale', 'Paramètres admin', 'Haute')

# ─── Catalogue et recherche ───────────────────────────────────────────────
f('Catalogue', 'Visiteur', WM, '/ · Accueil', 'categories, rechercher_prestataires()', 'Aucune', 'Région choisie', 'Familles, métiers et fiches vérifiées visibles sans compte', 'RLS prestataires', 'Haute')
f('Recherche', 'Visiteur', WM, '/recherche · Résultats', 'rechercher_prestataires(terme, zone, région, jour, budget, note, dispo)', 'Aucune', 'Critères', 'Fiches vérifiées et actives correspondantes ; jamais une fiche masquée ou non vérifiée', 'Fonction SQL', 'Haute')
f('Recherche', 'Visiteur', WM, 'Filtres', 'rechercher_prestataires()', 'Aucune', 'Budget, note, disponibilité', 'Filtrage côté serveur', 'Fonction SQL', 'Moyenne')
f('Catalogue', 'Visiteur', WM, '/categories · Familles, Métiers', 'categories', 'Aucune', '—', 'Arborescence familles / métiers ; métiers vides signalés « bientôt »', 'RLS categories', 'Basse')
f('Fiche', 'Visiteur', WM, '/prestataires/[id] · Fiche', 'prestataires, prestations, avis, calendrier_prestataire()', 'Fiche vérifiée et visible', 'Identifiant de fiche', 'Fiche, prestations, photos, avis signés prénom + initiales, disponibilités', 'RLS, Storage fiches', 'Haute')
f('Fiche', 'Visiteur', WM, 'Fiche → Prochaines dates', 'calendrier_prestataire(), creneau_disponible()', 'Aucune', 'Mois', 'Disponibilités réelles (jours fermés, saturés, réservés)', 'Fonctions SQL', 'Moyenne')
f('Avis', 'Visiteur', WM, 'Fiche → Avis', 'avis (select), signature_avis()', 'Aucune', '—', 'Avis publiés, non masqués, signés prénom + initiales', 'RLS avis', 'Moyenne')
f('Favoris', 'Client', WM, '/favoris · Favoris', 'favoris (insert/delete/select)', 'Session', 'Fiche', 'Ses favoris seulement', 'RLS favoris', 'Basse')

# ─── Réservations ─────────────────────────────────────────────────────────
f('Réservation', 'Client', WM, '/prestataires/[id]/reserver · Demande, DemandePrestation, DemandeLibre', 'reservations (insert) ; déclencheurs', 'Session client actif ; prestataire joignable (non bloqué)', 'Créneau, lieu, personnes, réponses, options, message', 'Demande créée en attente (ou confirmée si réservation directe) ; carte de demande dans la conversation ; notification et e-mail au prestataire', 'Déclencheurs, notifications, pg_net', 'Critique')
f('Réservation', 'Client', WM, 'Demande (réservation directe)', 'reservations (insert, mécanique instantanée)', 'Créneau libre', 'Créneau', 'Confirmée à l\'envoi si le créneau est libre ; refus si saturé', 'creneau_disponible()', 'Critique')
f('Réservation', 'Client', WM, 'Demande (série)', 'reservations (série 2 à 12)', 'Créneaux libres', 'Fréquence, occurrences', 'Série de réservations cohérente', 'Contraintes série', 'Moyenne')
f('Réservation', 'Client', WM, 'Demande urgente', 'reservations (urgence)', 'Session', 'Créneau proche', 'Demande signalée urgente au prestataire', 'Déclencheurs', 'Moyenne')
f('Réservation', 'Client', WM, '/reservations · Réservations', 'mes_reservations()', 'Session', '—', 'Ses réservations seulement (en attente, confirmées, passées)', 'RLS reservations', 'Haute')
f('Réservation', 'Client', WM, 'Réservations → Annuler', 'reservations (update statut annulee)', 'Demande en attente (ou règle d\'annulation)', 'Motif', 'Annulation tracée, notification au prestataire', 'reservations_guard_update', 'Haute')
f('Réservation', 'Prestataire', WM, 'Conversation → Confirmer / Refuser', 'reservations (update statut)', 'Demande en attente sur sa fiche', 'Décision', 'Confirmée (si créneau libre) ou refusée ; notification et e-mail au client', 'Déclencheurs, contrôle de créneau', 'Critique')
f('Réservation', 'Système', 'Serveur', 'Tâche cloturer-prestations', 'cloturer_prestations()', 'Créneau écoulé', '—', 'Réservation terminée, client invité à laisser un avis', 'pg_cron', 'Moyenne')
f('Réservation', 'Système', 'Serveur', 'Tâche signaler-demandes-sans-reponse', 'signaler_demandes_sans_reponse()', 'Délai de réponse dépassé', '—', 'Demande signalée au client', 'pg_cron', 'Moyenne')
f('Réservation', 'Système', 'Serveur', 'Tâche rappels-veille', 'envoyer_rappels()', 'Réservation confirmée pour le lendemain', '—', 'Notification et e-mail de rappel aux deux parties, une fois par date', 'pg_cron, pg_net, Resend', 'Moyenne')

# ─── Devis ────────────────────────────────────────────────────────────────
f('Devis', 'Prestataire', WM, '/devis/[reservation] · Devis', 'proposer_devis()', 'Demande en attente sur sa fiche ; pas de blocage', 'Lignes, total, validité', 'Devis envoyé dans la conversation ; le précédent est remplacé', 'Fonction SQL', 'Haute')
f('Devis', 'Client', WM, 'Conversation → Accepter / Refuser', 'repondre_devis()', 'Devis envoyé, non expiré, demande ouverte', 'Décision', 'Acceptation = réservation confirmée au prix du devis (créneau vérifié)', 'Fonction SQL', 'Critique')

# ─── Messagerie ───────────────────────────────────────────────────────────
f('Messagerie', 'Client', WM, 'Fiche → Écrire', 'ouvrir_conversation()', 'Session ; pas de blocage', 'Fiche', 'Conversation ouverte avec le prestataire', 'Fonction SQL', 'Haute')
f('Messagerie', 'Client, Prestataire', WM, '/messages · Messages', 'mes_conversations(), nombre_non_lus()', 'Session', '—', 'Ses conversations seulement, non lus', 'RLS conversations', 'Haute')
f('Messagerie', 'Client, Prestataire', WM, '/messages/[id] · Fil', 'messages (insert/select), Realtime', 'Participant de la conversation ; pas de blocage', 'Texte (≤ limite)', 'Message reçu en temps réel par l\'autre partie seulement ; push', 'RLS, Realtime, pg_net', 'Critique')
f('Messagerie', 'Client, Prestataire', WM, 'Fil → Pièce jointe', 'Storage messages (insert/select signé)', 'Participant', 'Photo, vidéo (≤ 25 Mo), PDF', 'Fichier privé, lien signé d\'une heure, visible des deux participants seulement', 'Storage, est_participant_du_chemin()', 'Critique')
f('Messagerie', 'Client, Prestataire', WM, 'Fil → Accusés de lecture', 'messages (update lu_le)', 'Destinataire', '—', 'Seul le destinataire marque lu ; contenu non modifiable', 'messages_guard_update', 'Moyenne')
f('Blocage', 'Client, Prestataire', WM, 'Fil → ⋯ / Bloquer ; Réglages → Personnes bloquées', 'blocages (insert/delete), mes_blocages()', 'Session', 'Personne', 'Plus d\'échange dans les deux sens ; seul l\'auteur voit le blocage', 'Déclencheurs blocage', 'Haute')
f('Signalement', 'Tous connectés', WM, 'Fiche, avis, message (appui long)', 'signaler()', 'Session', 'Cible, motif, précisions', 'Signalement reçu par l\'équipe, extrait du seul contenu signalé', 'Fonction SQL', 'Haute')

# ─── Avis et litiges ──────────────────────────────────────────────────────
f('Avis', 'Client', WM, '/avis/[reservation] · Avis', 'avis (insert)', 'Réservation terminée, un avis par réservation', 'Note 1–5, commentaire', 'Avis publié ; impossible sans prestation réalisée', 'RLS avis', 'Haute')
f('Litige', 'Client, Prestataire', WM, '/litiges/nouveau · Litige', 'ouvrir_litige()', 'Partie à la réservation', 'Motif, description, preuves', 'Litige ouvert, équipe notifiée', 'Fonction SQL, Storage litiges', 'Haute')
f('Litige', 'Client, Prestataire', WM, '/litiges, /litiges/[id] · Litiges', 'mes_litiges(), mon_litige(), repondre_litige()', 'Partie au litige', 'Message, pièce', 'Fil du litige entre les parties et l\'équipe ; notes internes invisibles', 'Fonctions SQL', 'Haute')

# ─── Notifications ────────────────────────────────────────────────────────
f('Notifications', 'Tous connectés', WM, '/notifications · Notifications', 'notifications (select/update lue)', 'Session', '—', 'Ses notifications ; lecture à l\'ouverture', 'RLS notifications', 'Moyenne')
f('Notifications', 'Tous connectés', M, 'Réglages → Notifications', 'preferences_notifications', 'Session', 'Catégories', 'Préférences par catégorie respectées par le serveur', 'RLS', 'Basse')
f('Notifications', 'Tous connectés', M, 'Enregistrement du téléphone', 'appareils (insert/delete)', 'Session, autorisation push', 'Jeton Expo', 'Jeton lié au compte ; retiré à la déconnexion ; purgé si invalide', 'Expo, APNs, FCM', 'Haute')
f('Notifications', 'Système', 'Serveur', 'Push', 'pousser_message(), notifier_*() via pg_net', 'Jeton valide, préférence active', 'Titre, début du message (≤ 140 car.)', 'Push au bon destinataire seulement', 'Expo Push API', 'Haute')
f('E-mails', 'Système', 'Serveur', 'Nouvelle demande, confirmation, rappel', 'envoyer_email() via pg_net', 'Clé Resend dans Vault ; adresse réelle', 'Nom, prestation, date, lieu, prix', 'E-mail dans la langue du destinataire, texte échappé ; journal sans adresse ni contenu', 'Resend', 'Moyenne')

# ─── Espace prestataire ───────────────────────────────────────────────────
f('Espace prestataire', 'Visiteur, Client', WM, '/devenir-prestataire · MaFiche', 'prestataires (insert), ma_fiche()', 'Session', 'Entreprise, métier, région', 'Fiche créée non vérifiée, invisible du public', 'RLS prestataires', 'Haute')
f('Espace prestataire', 'Prestataire', WM, '/espace/fiche · MaFiche', 'prestataires (update), Storage fiches', 'Propriétaire de la fiche', 'Présentation, zones, photos (≤ 10, de son dossier)', 'Fiche modifiée ; photos limitées à son dossier', 'RLS, contrainte photos_source', 'Haute')
f('Espace prestataire', 'Prestataire', WM, '/espace/prestations · MesPrestations, Prestation', 'prestations, prestation_options', 'Propriétaire', 'Titre, mécanique, prix, options, questions', 'Catalogue de la fiche', 'RLS', 'Haute')
f('Espace prestataire', 'Prestataire', WM, '/espace/disponibilites · MesDisponibilites', 'disponibilites, disponibilites_hebdo', 'Propriétaire', 'Horaires, fermetures', 'Calendrier public mis à jour', 'RLS', 'Haute')
f('Vérification', 'Prestataire', WM, '/espace/verification · Verification', 'pieces_verification, Storage verifications, soumettre_verification()', 'Dossier modifiable', 'Pièce d\'identité, selfie, NINEA / RCCM, réalisations', 'Dossier soumis ; pièces privées', 'Storage privé', 'Critique')

# ─── Administration ───────────────────────────────────────────────────────
A = 'Équipe (selon permission)'
f('Admin', A, W, '/admin', 'admin_moi(), admin_tableau_de_bord(), admin_actions_requises()', 'Membre de l\'équipe', 'Période', 'Indicateurs et actions en attente, selon les permissions', 'admin_membres', 'Haute')
f('Admin', A, W, '/admin/utilisateurs, /admin/utilisateurs/[id]', 'admin_utilisateurs(), admin_utilisateur(), admin_contact()', 'users.read', 'Recherche', 'Comptes ; coordonnées sur demande, tracée', 'Journal', 'Critique')
f('Admin', A, W, '/admin/utilisateurs/[id]', 'admin_changer_statut_compte(), Edge admin-actions, admin_changer_role()', 'users.write / providers.suspend', 'Statut, motif', 'Suspension, blocage de connexion, changement de rôle tracés', 'GoTrue admin, journal', 'Critique')
f('Admin', A, W, '/admin/utilisateurs/[id] → Sessions', 'admin_sessions(), admin_revoquer_sessions()', 'sessions.revoke', 'Session', 'Sessions révoquées, tracé', 'GoTrue', 'Haute')
f('Admin', A, W, '/admin/prestataires, /admin/prestataires/[id]', 'admin_prestataires(), admin_prestataire(), admin_consulter_piece(), examiner_verification()', 'providers.read / providers.validate', 'Dossier', 'Validation ou refus motivé ; chaque consultation de pièce tracée', 'Storage verifications', 'Critique')
f('Admin', 'Équipe (vérification)', M, 'ExamenVerifications, ExamenVerification', 'dossiers_a_examiner(), examiner_verification()', 'providers.validate', 'Dossier', 'Même contrôle que sur le web', 'Fonctions SQL', 'Critique')
f('Admin', A, W, '/admin/reservations, /admin/reservations/[id]', 'admin_reservations(), admin_reservation(), admin_annuler_reservation()', 'bookings.read / bookings.manage', 'Filtres, motif', 'Suivi et annulation motivée tracée', 'Journal', 'Haute')
f('Admin', A, W, '/admin/paiements', 'admin_reservations(acompte)', 'payments.read', 'Filtre acompte', 'Indicateur d\'acompte déclaratif, aucune transaction', '—', 'Basse')
f('Admin', A, W, '/admin/litiges, /admin/litiges/[id]', 'admin_litiges(), admin_litige(), admin_ecrire_litige(), admin_decider_litige()', 'disputes.read / disputes.manage', 'Décision, note interne', 'Décision et remboursement proposé tracés ; notes internes invisibles des parties', 'Journal', 'Haute')
f('Admin', A, W, '/admin/moderation, /admin/moderation/[id]', 'admin_signalements(), admin_signalement(), admin_traiter_signalement()', 'moderation.read / moderation.manage', 'Décision, gravité', 'Signalement traité ; contenu masqué si besoin', 'Journal', 'Haute')
f('Admin', A, W, '/admin/avis', 'admin_avis(), admin_moderer_avis()', 'reviews.read / reviews.manage', 'Motif', 'Avis masqué ou rétabli, tracé', 'Journal', 'Moyenne')
f('Admin', A, W, '/admin/catalogue', 'admin_catalogue(), admin_enregistrer_categorie(), admin_activer_categorie(), admin_activer_prestation(), admin_prestations()', 'catalog.read / catalog.write', 'Libellés, ordre, activation', 'Catalogue modifié, tracé', 'Journal', 'Moyenne')
f('Admin', A, W, '/admin/zones', 'admin_zones(), admin_activer_region()', 'zones.write', 'Région', 'Région ouverte ou fermée, tracé', 'Journal', 'Basse')
f('Admin', A, W, '/admin/notifications', 'admin_notifications(), admin_envois_push()', 'notifications.read', 'Filtres', 'Suivi des notifications et des envois push, sans contenu privé', '—', 'Moyenne')
f('Admin', A, W, '/admin/journal', 'admin_journal()', 'audit.read', 'Filtres', 'Journal inaltérable des actions de l\'équipe', 'journal_admin', 'Haute')
f('Admin', A, W, '/admin/securite', 'admin_securite()', 'security.read', 'Période', 'Événements de sécurité', '—', 'Moyenne')
f('Admin', A, W, '/admin/donnees', 'admin_demandes_donnees(), admin_creer_demande_donnees(), admin_traiter_demande_donnees(), admin_exporter_donnees()', 'privacy.read / privacy.manage', 'Demande', 'Demande d\'accès / effacement suivie ; export possible seulement pour une demande en cours, tracé', 'Journal', 'Critique')
f('Admin', A, W, '/admin/parametres', 'admin_parametres(), admin_modifier_parametre()', 'settings.read / settings.write', 'Valeur, motif', 'Paramètres (délais, limites de session) modifiés, tracés', 'Journal', 'Haute')
f('Admin', 'Super Admin', W, '/admin/equipe', 'admin_equipe(), admin_ajouter_membre(), admin_retirer_membre(), admin_roles_permissions()', 'admins.manage', 'E-mail, rôle', 'Membres et rôles gérés par le Super Admin seulement, tracés', 'admin_membres', 'Critique')
f('Admin', A, W, '/admin/statistiques', 'admin_statistiques(), admin_indicateurs_contenu()', 'analytics.read', 'Période', 'Statistiques agrégées', '—', 'Basse')
f('Admin', A, W, 'Exports', 'admin_exporter()', 'exports.run', 'Type, période', 'Export CSV tracé, limité aux données permises', 'Journal', 'Haute')
f('Admin', A, W, 'Recherche globale', 'admin_recherche()', 'Membre', 'Texte', 'Résultats limités aux permissions', '—', 'Moyenne')

# ─── Juridique et divers ──────────────────────────────────────────────────
f('Juridique', 'Visiteur', WM, '/mentions-legales, /conditions, /confidentialite ; Profil → Aide', '— (contenu statique)', 'Aucune', '—', 'Textes v0.3 avec bandeau « projet »', 'juridique.ts', 'Moyenne')
f('Aide', 'Visiteur', W, '/aide', '—', 'Aucune', '—', 'Aide et contact', '—', 'Basse')
f('Référencement', 'Visiteur', W, '/robots.txt, /sitemap.xml', '—', 'Aucune', '—', 'noindex tant que l\'ouverture n\'est pas décidée', 'INDEXATION', 'Basse')
f('Paiement', 'Client', WM, '— (non implémenté)', '—', '—', '—', 'Aucun paiement en ligne : acompte déclaratif seulement (Phase 7)', 'Wave / Orange Money à venir', 'Critique')

sortie = pathlib.Path(sys.argv[1])
with sortie.open('w', newline='') as fichier:
    ecrivain = csv.writer(fichier)
    ecrivain.writerow(COLONNES)
    for i, ligne in enumerate(L, 1):
        ecrivain.writerow([f'FCT-{i:03d}'] + ligne)
print(len(L), 'fonctionnalités')
