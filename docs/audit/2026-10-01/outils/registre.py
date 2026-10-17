"""Registre de l'audit : la matrice de tests et les anomalies, source unique de
matrice-tests.csv, anomalies.md et du tableau de bord. Mis à jour à chaque phase.

    python3 docs/audit/2026-10-01/outils/registre.py
"""
import csv
import pathlib

ICI = pathlib.Path(__file__).resolve().parent.parent

COLONNES = ['ID', 'Plateforme', 'Module', 'Use Case', 'Test', 'Précondition', 'Étapes', 'Résultat attendu',
            'Sévérité', 'Référence', 'Statut', 'Evidence', 'Anomalie', 'Retest']
STATUTS = {'PASS', 'FAIL', 'BLOCKED', 'N/A', 'PARTIAL'}
SEVERITES = {'Critical', 'High', 'Medium', 'Low', 'Informational'}

TESTS: list[dict] = []


def t(id_, plateforme, module, cas, test, precondition, etapes, attendu, severite, reference, statut,
      evidence='', anomalie='', retest=''):
    assert statut in STATUTS, (id_, statut)
    assert severite in SEVERITES, (id_, severite)
    assert all(x['ID'] != id_ for x in TESTS), id_
    TESTS.append(dict(zip(COLONNES, [id_, plateforme, module, cas, test, precondition, etapes, attendu,
                                     severite, reference, statut, evidence, anomalie, retest])))


E3 = 'apps/web/e2e/audit/03-web.spec.ts'
NAV = 'Playwright, site en mode production, base locale'

# ─── Phase 3 — tests fonctionnels du site ─────────────────────────────────
t('WEB-001', 'Web', 'Navigation', 'Page inconnue', 'Adresse inexistante', 'Aucune', 'GET /page-qui-n-existe-pas',
  'Statut 404, page du site (en-tête, pied, liens), aucun détail technique', 'Low', 'ASVS V16.5', 'PASS', f'{E3} — {NAV}', 'ANO-004',
  'Avant : page 404 par défaut de Next.js, en anglais ; après correction : page du site, retestée')
t('WEB-002', 'Web', 'Fiche', 'Fiche inconnue', 'Identifiant de fiche inexistant', 'Aucune', 'GET /prestataires/<uuid nul>',
  'Statut 404', 'Low', 'ASVS V16.5', 'PASS', E3)
t('WEB-003', 'Web', 'Navigation', 'Identifiants mal formés', "Texte, injection, octet nul dans l'adresse de 8 routes", 'Aucune',
  "GET /prestataires/abc, /prestataires/1'or'1'='1, /messages/abc, /admin/reservations/abc…", 'Jamais de 5xx, aucun détail technique',
  'Medium', 'OWASP A10:2025', 'PASS', E3)
t('WEB-004', 'Web', 'Session', 'Utilisateur non connecté', '10 pages privées hors session', 'Aucune session',
  'Ouvrir /compte, /messages, /reservations, /admin, /devis/…', 'Renvoi vers /connexion avec le paramètre retour exact',
  'High', 'ASVS V8.2', 'PASS', E3)
t('WEB-005', 'Web', 'Autorisation', 'Mauvais rôle', "Un client ouvre l'espace prestataire et l'administration", 'Client connecté',
  'Ouvrir /espace puis /admin', "/espace → /devenir-prestataire ; /admin → « Accès refusé », aucun tableau", 'High', 'OWASP A01:2025', 'PASS', E3)
t('WEB-006', 'Web', 'Autorisation', 'Mauvais rôle', "Un prestataire ouvre l'administration", 'Prestataire connecté',
  'Ouvrir /admin/utilisateurs', '« Accès refusé », aucune donnée de compte', 'High', 'OWASP A01:2025', 'PASS', E3)
t('WEB-007', 'Web', 'Autorisation', "Rôle d'équipe sans permission", 'Finance ouvre la modération', 'Membre Finance connecté',
  'Ouvrir /admin/moderation', 'Accès refusé', 'High', 'OWASP A01:2025', 'PASS', E3)
t('WEB-008', 'Web', 'Authentification', 'Mauvais mot de passe', 'Message identique pour une adresse connue et inconnue', 'Aucune',
  'Deux tentatives, comparaison des messages', 'Même message, pas d’énumération des comptes', 'Medium', 'ASVS V6.3', 'PASS', E3)
t('WEB-009', 'Web', 'Inscription', 'Données invalides / manquantes / extrêmes', 'Champs vides, nom de 121 caractères, adresse invalide, mot de passe court',
  'Aucune', 'Soumettre le formulaire avec chaque erreur', 'Messages par champ, aucun compte créé', 'Medium', 'ASVS V2.2', 'PASS', E3)
t('WEB-010', 'Web', 'Messagerie', 'Double clic', 'Double clic sur Envoyer', 'Client connecté, conversation ouverte',
  'Saisir un message, double-cliquer Envoyer, compter en base', 'Un seul message enregistré', 'Medium', 'OWASP A10:2025', 'PASS', E3)
t('WEB-011', 'Web', 'Session', 'Retour navigateur', 'Retour arrière après déconnexion', 'Client connecté',
  'Réservations → Se déconnecter → retour arrière ×2', "Aucun contenu privé réaffiché (pages privées en no-store)", 'High', 'ASVS V14.3', 'PASS', E3)
t('WEB-012', 'Web', 'Session', 'Plusieurs onglets', 'Déconnexion dans un onglet', 'Deux onglets connectés',
  "Se déconnecter dans l'un, naviguer dans l'autre", "L'autre onglet est renvoyé vers la connexion", 'High', 'ASVS V7.4', 'PASS', E3)
t('WEB-013', 'Web', 'Session', 'Session expirée', "Inactivité dépassée (cookie d'activité reculé de 2 h)", 'Client connecté',
  'Reculer presta-activite, ouvrir /reservations puis /compte', 'Renvoi vers /connexion?raison=inactivite, session révoquée côté serveur',
  'High', 'ASVS V7.3', 'PASS', E3)
t('WEB-014', 'Web', 'Messagerie', 'Réseau lent', 'Réponse de l’API retardée de 2,5 s', 'Client connecté',
  'Retarder mes_conversations, ouvrir /messages', 'Indicateur de chargement, puis la liste', 'Low', 'Ergonomie', 'PASS', E3)
t('WEB-015', 'Web', 'Messagerie', 'Perte réseau', "Hors ligne pendant l'envoi d'un message", 'Client connecté',
  'Passer hors ligne, Envoyer, revenir en ligne, Envoyer', "Message d'erreur, puis un seul envoi réussi", 'Medium', 'OWASP A10:2025', 'PASS', E3)
t('WEB-016', 'Web', 'Réservations', 'Erreur serveur', 'L’API des réservations répond 500', 'Client connecté',
  'Forcer 500 sur mes_reservations, ouvrir /reservations', "Un message d'erreur, pas une liste vide", 'Medium', 'OWASP A10:2025',
  'PASS', f'{E3} ; avant : capture « Aucune réservation » (FAIL)', 'ANO-002', 'Corrigé : « Impossible de charger ces informations » + Réessayer ; retesté')
t('WEB-017', 'Web', 'Recherche', 'Données extrêmes', '5 000 caractères, injection SQL, %_, balise script, 200 émojis', 'Aucune',
  'GET /recherche?terme=…', 'Jamais de 5xx, aucun détail technique', 'Medium', 'OWASP A05:2025', 'PASS', E3)
t('WEB-018', 'Web (iPhone 13)', 'Responsive', 'Petit écran', '6 pages publiques sans défilement horizontal', 'Aucune',
  'Mesurer scrollWidth à 390 px', 'Aucun débordement', 'Low', 'WCAG 1.4.10', 'PASS', E3)
t('WEB-019', 'Web (Safari / WebKit)', 'Compatibilité', 'Navigateur Safari', 'Accueil, recherche, fiche sous WebKit', 'Aucune',
  'Ouvrir les pages', 'Pages affichées', 'Medium', 'Compatibilité', 'PASS', E3)
t('WEB-020', 'Web (Safari / WebKit)', 'Compatibilité', 'Navigateur Safari', 'Connexion sous WebKit', 'Compte client',
  'Se connecter sur http://localhost:3400', 'Session ouverte', 'Medium', 'Compatibilité', 'BLOCKED',
  "WebKit n'enregistre pas les cookies Secure sur http://localhost (aucun cookie sb-*) : à vérifier en HTTPS")

EP = 'apps/web/e2e/audit/03-planning.spec.ts'
t('WEB-021', 'Web', 'Espace prestataire', 'Transaction interrompue', 'Coupure réseau pendant l’enregistrement du planning', 'Prestataire, planning de 7 jours',
  'Interrompre la requête d’écriture, compter les plages en base', 'Le planning reste entier', 'High', 'OWASP A10:2025', 'PASS',
  f'{EP} ; avant correction : 0 plage restante (FAIL)', 'ANO-003', 'Corrigé (fonction enregistrer_semaine, une transaction) ; retesté')
t('WEB-022', 'Web', 'Espace prestataire', 'Chargement raté', 'Enregistrer après un chargement raté du planning', 'Prestataire, planning de 7 jours',
  'Forcer 500 au chargement, ouvrir un jour, enregistrer', 'Erreur affichée, rien d’enregistré', 'High', 'OWASP A10:2025', 'PASS',
  f'{EP} ; avant correction : 7 jours remplacés par 1 (FAIL)', 'ANO-003', 'Corrigé (état d’erreur, pas de formulaire) ; retesté')

E4 = 'apps/web/e2e/audit/04-api.spec.ts'
API_REF = 'OWASP API Security Top 10 (2023)'
t('API-001', 'API', 'PostgREST', 'Sans authentification', '22 tables privées interrogées sans session', 'Clé anonyme seule',
  'GET /rest/v1/<table>?select=*', 'Aucune ligne', 'Critical', 'OWASP A01:2025 / API1', 'PASS', E4)
t('API-002', 'API', 'Jetons', 'Mauvais jeton', 'Jeton illisible, signé avec un autre secret, algorithme « none »', 'Aucune',
  'GET /rest/v1/reservations avec chaque jeton', '401', 'Critical', 'ASVS V9.1 / API2', 'PASS', E4)
t('API-003', 'API', 'Jetons', 'Jeton expiré', 'Jeton valide mais expiré', 'Aucune', 'GET avec exp passé', '401 « JWT expired »', 'High', 'ASVS V9.2', 'PASS', E4)
t('API-004', 'API', 'Jetons', 'Jeton modifié', 'Rôle « service_role » glissé dans un vrai jeton sans le resigner', 'Jeton client',
  'GET /rest/v1/journal_admin', '401', 'Critical', 'ASVS V9.1', 'PASS', E4)
t('API-005', 'API', 'Fonctions', 'ID inexistant / mal formé', 'Litige inexistant, réservation inexistante, identifiant non UUID', 'Client connecté',
  'rpc mon_litige(uuid nul) ; GET reservations?id=eq.pas-un-uuid', '404 « introuvable », 200 [] , 400', 'Low', 'OWASP A10:2025', 'PASS',
  f'{E4} ; avant correction : 500 (FAIL)', 'ANO-005', 'Corrigé (PT404 au lieu de P0002) ; retesté : 404')
t('API-006', 'API', 'PostgREST', 'Payload incomplet / malformé', 'Sans date, date invalide, type faux, JSON cassé', 'Client connecté',
  'POST /rest/v1/reservations', '4xx propre, jamais 5xx', 'Medium', API_REF, 'PASS', E4)
t('API-007', 'API', 'PostgREST', 'Payload supplémentaire', 'Colonne inconnue dans la charge', 'Client connecté', 'POST avec champ_inconnu', '400, rien de créé', 'Medium', 'API3 (mass assignment)', 'PASS', E4)
t('API-008', 'API', 'Messagerie', 'Données extrêmes', 'Message de 100 000 caractères', 'Participant', 'POST /rest/v1/messages', '4xx (contrainte de longueur)', 'Medium', API_REF, 'PASS', E4)
t('API-009', 'API', 'PostgREST', 'Paramètres extrêmes', 'limit 10⁶, offset énorme, tri hostile, filtre injecté, embarquement de profils et réservations', 'Aucune',
  'GET /rest/v1/prestataires?…', 'Jamais de 5xx ; aucune donnée liée privée', 'High', 'OWASP A05:2025', 'PASS', E4)
t('API-010', 'API', 'PostgREST', 'Documentation exposée', 'Description OpenAPI sans session', 'Aucune', 'GET /rest/v1/', 'Limitée aux objets publics', 'Low', 'OWASP A02:2025', 'PARTIAL',
  f'{E4} ; 134 Ko avant, 76 Ko après (tables privées retirées)', 'ANO-008', 'Droits des visiteurs retirés sur 11 tables privées ; reste la description des objets publics')
t('API-011', 'API', 'GraphQL', 'Documentation exposée', 'Introspection GraphQL sans session', 'Aucune', 'POST /graphql/v1', 'Aucun schéma',
  'Low', 'OWASP A02:2025', 'PASS', f'{E4} ; extension pg_graphql absente en local et en production (catalogue lu)')
t('API-012', 'Web', 'Routes Next', 'Origine croisée', '/api/session et /api/activite depuis un autre site ; GET sur /api/activite', 'Aucune',
  'Sec-Fetch-Site: cross-site', '403 ; jamais de jeton de renouvellement ; no-store ; 405', 'High', 'ASVS V13.2', 'PASS', E4)
t('API-013', 'Web', 'Actions serveur', 'CSRF', 'Action serveur appelée avec une autre origine', 'Aucune', 'POST /connexion, Origin étranger', 'Refusée', 'High', 'OWASP A01:2025', 'PASS', E4)
t('API-014', 'API', 'Edge Functions', 'Méthode, jeton, rôle, corps', 'supprimer-compte et admin-actions : GET, sans jeton, clé anonyme, client, Finance, action inconnue, UUID invalide, JSON cassé', 'Client et Finance connectés',
  'Appels directs', '405, 401, 403, 400 ; aucun compte bloqué', 'Critical', 'API5 (BFLA)', 'PASS', E4)
t('API-015', 'API', 'Storage', 'Fichiers privés', 'Pièce jointe de message et pièce d’identité sans session, liste, URL publique forgée', 'Aucune',
  'download / list / object/public', 'Refusé', 'Critical', 'OWASP A01:2025', 'PASS', E4)
t('API-016', 'API', 'Storage', 'Énumération', 'Lister le compartiment public `fiches`', 'Aucune', 'list(<dossier d’une fiche non publiée>)', 'Aucun fichier listé',
  'Medium', 'OWASP A01:2025', 'PASS', f'{E4} ; avant correction : 1 fichier listé (FAIL)', 'ANO-006', 'Corrigé (lecture réservée au propriétaire) ; retesté : 0')
t('API-017', 'API', 'Messagerie', 'Répétition massive', '60 messages en rafale', 'Participant', '60 POST simultanés', 'Limite de débit', 'Low', 'API4 (ressources)', 'PARTIAL',
  f'{E4} ; 60/60 acceptés en 147 ms (diagnostic hors banc) — atténué par le blocage, la limite de 3 demandes et de conversations par jour', 'ANO-009')
t('API-018', 'API', 'Signalements', 'Répétition / concurrence', '10 signalements simultanés de la même cible', 'Client connecté', '10 rpc signaler en parallèle', 'Un seul signalement',
  'Low', 'OWASP A10:2025', 'PASS', f'{E4} ; avant correction : 9 enregistrés (FAIL)', 'ANO-007', 'Corrigé (index unique partiel) ; retesté : 1')

E5 = 'apps/web/e2e/audit/05-sessions.spec.ts'
t('SES-001', 'Web', 'Cookies', 'Attributs des cookies', 'Cookies de session après connexion (mode production)', 'Client connecté',
  'Lire les cookies du navigateur', 'HttpOnly, SameSite=Lax, Secure, Path=/', 'High', 'ASVS V7.1 / OWASP A07:2025', 'PASS',
  f'{E5} ; durée 400 jours, encadrée par l’inactivité (60 min, 30 min équipe) et la durée maximale (30 j) côté serveur')
t('SES-002', 'Web', 'Jetons', 'Stockage navigateur', 'Jetons dans document.cookie, localStorage, sessionStorage, IndexedDB, URL', 'Client connecté',
  'Inspecter la page', 'Aucun jeton lisible', 'High', 'ASVS V7.1 / MASVS-STORAGE', 'PASS', f'{E5} ; aucune base IndexedDB')
t('SES-003', 'Web', 'Sessions', 'Logout', 'Jeton de renouvellement après déconnexion', 'Client connecté', 'Se déconnecter puis renouveler avec l’ancien jeton', 'Refusé', 'High', 'ASVS V7.4', 'PASS', E5)
t('SES-004', 'API', 'Jetons', 'Token révoqué', 'Jeton d’accès après déconnexion (table et fonction)', 'Client connecté', 'Se déconnecter puis appeler l’API avec l’ancien jeton', '401',
  'High', 'ASVS V7.4 / Go-No-Go', 'PASS', f'{E5} ; avant correction : 200 pendant 60 min (FAIL)', 'ANO-011', 'Corrigé (vérification de session avant chaque requête) ; retesté : 401')
t('SES-005', 'API', 'Jetons', 'Rotation', 'Jeton de renouvellement volé, rejoué après deux rotations', 'Compte jetable', 'A→B→C puis A', 'A refusé (refresh_token_already_used)',
  'Medium', 'ASVS V7.4', 'PASS', f'{E5} ; parent rejoué juste après une rotation → session active rendue (conçu par GoTrue) ; pas de révocation de la lignée', 'ANO-012')
t('SES-006', 'Web', 'Mot de passe', 'Changement de mot de passe', 'Les autres appareils perdent leur session', 'Compte jetable, deux sessions', 'Changer le mot de passe sur le site', 'Session de l’autre appareil révoquée', 'High', 'ASVS V7.4', 'PASS', E5)
t('SES-007', 'API', 'Comptes', 'Compte bloqué', 'Renouvellement, connexion et jeton d’accès après blocage', 'Compte à bloquer', 'Bloquer par admin-actions puis réutiliser', 'Tout refusé',
  'High', 'ASVS V7.4', 'PASS', f'{E5} ; avant correction : jeton d’accès accepté jusqu’à 60 min (FAIL)', 'ANO-011', 'Corrigé ; retesté : 401')
t('SES-008', 'API', 'Mot de passe', 'Politique de mot de passe', 'Inscription directe avec « password »', 'Aucune', 'signUp par l’API', 'Refus weak_password', 'Medium', 'ASVS V6.2', 'PASS', E5)
t('SES-009', 'API', 'Mot de passe', 'Reset password', 'Réponse pour une adresse connue et inconnue', 'Aucune', 'resetPasswordForEmail ×2', 'Même réponse', 'Medium', 'ASVS V6.3', 'PASS', E5)
t('SES-010', 'Web', 'Sessions', 'Expiration', 'Durée maximale de 30 jours dépassée', 'Prestataire connecté', 'Reculer presta-ouverture de 31 jours', '/connexion?raison=duree', 'Medium', 'ASVS V7.3', 'PASS', E5)
t('SES-011', 'Web', 'Sessions', 'Expiration', 'Inactivité de 40 min : équipe et client', 'Super Admin puis client', 'Reculer presta-activite', '/admin fermé ; /compte ouvert', 'Medium', 'ASVS V7.3', 'PASS', E5)
t('SES-012', 'API', 'Sessions', 'Multi-appareils', 'Fermer la session d’un autre appareil', 'Compte jetable, deux sessions', 'fermer_une_session', 'Session fermée non renouvelable', 'Medium', 'ASVS V7.5', 'PASS', E5)
t('SES-013', 'API', 'Authentification', 'MFA', 'Double authentification de l’équipe', 'Super Admin', 'listFactors ; appel admin', 'Second facteur exigé pour l’administration',
  'High', 'ASVS V6.3 (niveau 2) / OWASP A07:2025', 'PASS', f'{E5} ; avant correction : 0 facteur, niveau aal1, administration accessible (FAIL) ; après (07/10) : aal2 exigé', 'ANO-010', 'Corrigé ; retesté en local')
t('SES-014', 'API', 'Sessions', 'Token révoqué (équipe)', 'Session d’un administrateur fermée', 'Admin connecté', 'admin_moi et pièce d’identité avec l’ancien jeton', '401 et refus',
  'Critical', 'ASVS V7.4 / Go-No-Go', 'PASS', f'{E5} ; avant correction : accès possible pendant 60 min', 'ANO-011', 'Corrigé ; retesté')
t('SES-099', 'API', 'Authentification', 'Brute force', '35 mauvais mots de passe depuis une même adresse IP', 'Aucune', 'signInWithPassword ×35', 'Limitation (429)',
  'Medium', 'ASVS V6.3 / OWASP A07:2025', 'PARTIAL', f'{E5} ; en local, GoTrue n’applique pas de limite de connexion. Production, tableau de bord (05/10) : 30 inscriptions et connexions par 5 min et par adresse IP ; réglage vu, non éprouvé (aucune attaque sur la production)', 'ANO-013')

E6 = 'apps/web/e2e/audit/06-autorisations.spec.ts'
BOLA = 'OWASP A01:2025 / API1 (BOLA)'
t('AUTHZ-001', 'API', 'Réservations', 'Données de B', 'Lire, modifier, supprimer la réservation d’un autre client (et d’un autre prestataire)', 'Client B, prestataire B', 'GET/PATCH/DELETE ciblés', 'Rien lu, rien modifié', 'Critical', BOLA, 'PASS', E6)
t('AUTHZ-002', 'API', 'Messagerie', 'Messages de B', 'Lire et écrire dans la conversation d’autrui, usurper l’auteur, viser la réservation', 'Client B', 'GET et 3 POST', 'Aucun message lu ni créé', 'Critical', BOLA, 'PASS', E6)
t('AUTHZ-003', 'API', 'Comptes', 'Données de B', 'Notifications, téléphone, favoris, appareils, blocages d’autrui', 'Client B', 'GET, PATCH, 3 POST au nom de A', 'Rien lu ni écrit', 'High', BOLA, 'PASS', E6)
t('AUTHZ-004', 'API', 'Devis, litiges', 'Paiements/engagements de B', 'Lire et accepter le devis d’autrui ; lire et répondre au litige d’autrui', 'Client B', 'GET, repondre_devis, mon_litige, repondre_litige', 'Refusé, devis inchangé', 'Critical', BOLA, 'PASS', E6)
t('AUTHZ-005', 'API', 'Avis', 'Données de B', 'Modifier ou supprimer l’avis d’autrui (client B, prestataire visé)', 'Client B, prestataire B', 'PATCH, DELETE', 'Avis inchangé', 'High', BOLA, 'PASS', E6)
t('AUTHZ-006', 'API', 'Espace prestataire', 'Données de B', 'Modifier ou supprimer la fiche d’un autre, ajouter une prestation, vider son planning, fermer un jour', 'Prestataire B', 'PATCH, DELETE, POST', 'Rien modifié', 'Critical', BOLA, 'PASS', E6)
t('AUTHZ-007', 'API', 'Vérification', 'Documents de B', 'Pièces, statut et fichiers du dossier d’un autre prestataire ; dépôt dans son dossier', 'Prestataire A', 'GET, download, upload', 'Refusé', 'Critical', BOLA, 'PASS', E6)
t('AUTHZ-008', 'API', 'Storage', 'Fichiers de B', 'Pièce jointe d’une conversation d’autrui : lecture, liste, lien signé, dépôt', 'Client B', 'download, list, createSignedUrl, upload', 'Refusé', 'Critical', BOLA, 'PASS', E6)
t('AUTHZ-009', 'API', 'Temps réel', 'Messages de B', 'Abonnement aux messages et notifications de toute la base', 'Client B', 'postgres_changes, message posté chez A', 'Aucun événement d’autrui', 'Critical', BOLA, 'PASS', E6)
t('AUTHZ-010', 'API', 'Administration', 'Client → Admin, Prestataire → Admin', '53 fonctions d’administration appelées par un client et un prestataire', 'Client A, prestataire A', '106 appels RPC avec des paramètres plausibles', 'Toutes refusées (admin_moi : null)', 'Critical', 'API5 (BFLA)', 'PASS', E6)
t('AUTHZ-011', 'API', 'Administration', 'Rôle d’équipe sans permission', '11 actions hors permission (Finance, Modération, Support, Opérations, Admin → Super Admin)', '6 rôles d’équipe', 'Appels RPC', 'Toutes refusées, rien modifié', 'Critical', 'API5 (BFLA)', 'PASS', E6)
t('AUTHZ-012', 'API', 'Administration', 'Admin sur lui-même', 'Suspendre son propre compte', 'Super Admin', 'admin_changer_statut_compte(soi)', 'Refusé', 'Medium', 'OWASP A01:2025', 'PASS', E6)
t('AUTHZ-013', 'API', 'Profils', 'Escalade (rôle, statut)', 'Se donner le rôle prestataire ou admin, se réactiver, changer la version des conditions, s’ajouter à l’équipe', 'Client A, compte suspendu', 'PATCH, POST', 'Rien modifié', 'Critical', 'API3 / OWASP A01:2025', 'PASS', E6)
t('AUTHZ-014', 'API', 'Fiche', 'Escalade (verifie)', 'Se vérifier soi-même ; créer une fiche déjà vérifiée', 'Prestataire N, client B', 'PATCH, POST', 'Rien modifié', 'Critical', 'API3', 'PASS', E6)
t('AUTHZ-015', 'API', 'Réservations', 'Paramètres falsifiés (status, price, amount, ids)', 'Confirmer soi-même, fixer le prix, déclarer l’acompte payé, changer de partie ou de date ; créer confirmée, payée, au nom d’autrui, chez une fiche non vérifiée', 'Client A, prestataire B', '4 PATCH, 4 POST', 'Champs serveur intacts, créations refusées', 'Critical', 'API3 / fraude', 'PASS', E6)
t('AUTHZ-016', 'API', 'Messagerie', 'Paramètres falsifiés (type, auteur)', 'Faux messages « demande » et « devis », réécriture, changement d’auteur, se marquer lu', 'Client A', 'POST, 3 PATCH', 'Rien créé ni modifié', 'High', 'API3', 'PASS', E6)
t('AUTHZ-017', 'API', 'Avis', 'Paramètres falsifiés', 'Changer la cible et la réservation, note hors bornes, se démasquer ; avis sans prestation ou sur la réservation d’autrui', 'Client A', 'PATCH, POST', 'Rien modifié ni créé', 'High', 'API3 / fraude', 'PASS', E6)
t('AUTHZ-018', 'API', 'Devis, notifications', 'Écriture directe', 'Modifier un devis (montant, statut) ; créer une notification pour autrui (hameçonnage)', 'Prestataire A, client A', 'PATCH, POST', 'Refusé', 'High', 'API3', 'PASS', E6)
t('AUTHZ-019', 'API', 'Comptes', 'Compte suspendu', 'Nouvelle demande, nouvelle conversation ; message dans une conversation existante', 'Compte suspendu', 'POST, rpc', 'Nouvelles demande et conversation refusées', 'High', 'OWASP A01:2025', 'PASS',
  f'{E6} ; écrire dans une conversation existante reste possible, comme l’annonce l’administration (réservations en cours) ; le blocage coupe tout')
t('AUTHZ-020', 'API', 'Comptes', 'Compte supprimé', 'Ancien jeton et ancien jeton de renouvellement après suppression', 'Compte jetable', 'supprimer-compte puis lecture, écriture, renouvellement', 'Rien lu, rien écrit, plus de session', 'High', 'OWASP A01:2025', 'PASS', E6)
t('AUTHZ-021', 'API', 'Fiche', 'Suppression destructrice', 'Le prestataire supprime directement sa fiche liée à des réservations et des avis', 'Prestataire B', 'DELETE /prestataires', 'Refus, historique conservé', 'High', 'Intégrité', 'PASS', f'{E6} ; 409 (clés étrangères)')

E7 = 'apps/web/e2e/audit/07-securite.spec.ts'
t('SEC-001', 'Web', 'En-têtes', 'Security Misconfiguration', 'CSP, HSTS, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy, X-Powered-By sur 5 pages', 'Aucune',
  'GET et lecture des en-têtes', 'CSP à nonce + strict-dynamic, sans unsafe-inline/eval ; frame-ancestors none ; HSTS 2 ans', 'High', 'OWASP A02:2025 / ASVS V3.4', 'PASS', E7)
t('SEC-002', 'Web', 'Injection', 'XSS stockée', 'Charges XSS dans fiche, avis, message, affichées sur 9 pages publiques et d’administration', 'Super Admin, client A',
  'Injecter puis afficher ; guetter un script exécuté ou une boîte de dialogue', 'Texte affiché, rien d’exécuté', 'Critical', 'OWASP A05:2025', 'PASS',
  f'{E7} ; aucun dangerouslySetInnerHTML ni innerHTML dans le code')
t('SEC-003', 'Web', 'Redirections', 'Open redirect', '6 variantes (URL absolue, //, /\\, tabulation, javascript:, encodée) + lien d’e-mail', 'Client B',
  'Se connecter avec retour= ; /auth/callback?suite=', 'Toujours sur le site', 'Medium', 'OWASP A01:2025 / ASVS V5.1', 'PASS', E7)
t('SEC-004', 'Web', 'Secrets', 'Secrets exposés', 'Clé de service, secret des jetons, clés privées, Resend, Vercel, Google dans les 65 fichiers servis', 'Build de production',
  'Analyse des fichiers .next/static', 'Aucun secret ; seuls des jetons « anon »', 'Critical', 'OWASP A02:2025', 'PASS', f'{E7} ; une fausse alerte (préfixe dans le code de supabase-js) écartée')
t('SEC-005', 'Web', 'Méthodes HTTP', 'Méthodes inattendues', 'PUT, DELETE, PATCH, OPTIONS sur les pages et routes', 'Aucune', '16 requêtes', 'Jamais de 5xx', 'Low', 'OWASP A02:2025', 'PASS', E7)
t('SEC-006', 'API', 'Injection', 'SQL Injection', 'Charges SQL dans le terme de recherche (dont pg_sleep)', 'Client A', 'rpc rechercher_prestataires', 'Pas d’erreur, pas de délai, que des fiches vérifiées',
  'Critical', 'OWASP A05:2025', 'PASS', f'{E7} ; aucune fonction de l’API n’exécute de SQL dynamique')
t('SEC-007', 'API', 'Journalisation', 'Logging (A09)', 'Journal d’équipe : effacer, réécrire (équipe et clé de service) ; consultation d’une pièce inscrite', 'Super Admin',
  'DELETE, PATCH, admin_consulter_piece', 'Inaltérable ; consultation tracée', 'High', 'OWASP A09:2025', 'PASS', E7)
t('SEC-008', 'Dépendances', 'Supply chain', 'Packages vulnérables', 'pnpm audit des dépendances de production', 'Lockfile', 'pnpm audit --prod', 'Aucune vulnérabilité exploitable',
  'Medium', 'OWASP A03:2025', 'PASS', '579 dépendances : 1 modérée (uuid 7.0.3, via xcode@3.0.1 d’Expo, outil de build seulement, absent de l’appli)', 'ANO-015')
t('SEC-009', 'Dépôt', 'Secrets', 'Secrets dans Git', 'Historique complet : fichiers sensibles et motifs de secrets', 'Dépôt', 'git log -p sur 118 commits', 'Aucun', 'Critical', 'OWASP A02:2025', 'PASS',
  'Aucun fichier .p8/.p12/.jks/.env/…, aucune clé ni jeton ; une référence Git parasite « main 2 » fait échouer git log --all')
t('SEC-010', 'Web (production)', 'TLS', 'TLS / HTTPS', 'En-têtes, redirection HTTP, versions TLS, certificat (observation passive)', 'Aucune',
  '1 GET https, 1 GET http, 4 poignées de main TLS', 'HTTPS imposé, TLS 1.2/1.3 seulement, en-têtes identiques au local', 'High', 'ASVS V12.1', 'PASS',
  '308 vers HTTPS ; TLS 1.0/1.1 refusés ; certificat Let’s Encrypt jusqu’au 27/12/2026')
t('SEC-011', 'iOS', 'Secrets', 'Secrets dans l’appli', 'Code Hermes et configuration embarquée de la build 12', 'IPA build 12',
  'strings + configuration EXConstants', 'Seule la clé anonyme', 'Critical', 'MASVS-CODE / MASVS-STORAGE', 'PASS', 'Clé « anon » du projet de production ; fausse alerte (préfixe de bibliothèque) écartée')
t('SEC-012', 'Code', 'Journalisation', 'Secrets dans les logs', 'console.* dans le code du site, de l’appli, des paquets et des fonctions', 'Code source', 'grep', 'Aucun jeton ni donnée personnelle journalisés',
  'Medium', 'OWASP A09:2025', 'PASS', 'Aucun appel console.* dans le code')
t('SEC-013', 'Exploitation', 'Supervision', 'Alerting (A09)', 'Remontée des erreurs et alertes de sécurité', 'Production', 'Revue de la configuration', 'Erreurs collectées, alertes sur les événements sensibles',
  'Medium', 'OWASP A09:2025', 'PASS', 'Avant correction : ni Sentry ni équivalent (FAIL) ; après (07/10) : erreurs du site et de l’appli dans la base, alertes aux Super Admins. Les échecs de connexion restent invisibles (non journalisés par Supabase Auth)', 'ANO-014', 'Corrigé ; retesté en local')

EU = 'apps/web/e2e/audit/07-televersements.spec.ts'
t('UPL-001', 'API', 'Stockage', 'Dépôts légitimes', 'Photo de fiche, pièce de messagerie, de litige, de vérification', 'Comptes de test', 'POST /storage/v1/object', 'Acceptés', 'Medium', 'Mission §13', 'PASS', EU)
t('UPL-002', 'API', 'Stockage', 'Taille maximale', 'Limite du bucket à l’octet près (fiches 5 Mo, messages 25 Mo)', 'Prestataire A, client A', 'Dépôt à la limite puis limite + 1', 'Limite acceptée, au-delà refusé',
  'Medium', 'Mission §13, OWASP API4:2023', 'PASS', f'{EU} ; au-delà : 413 EntityTooLarge')
t('UPL-003', 'API', 'Stockage', 'Types interdits', 'HTML, SVG, JS, exécutable, binaire, texte, GIF dans 3 stockages', 'Comptes de test', '21 dépôts', 'Tous refusés', 'High', 'Mission §13, OWASP A05:2025', 'PASS', f'{EU} ; 21 refus (400)')
t('UPL-004', 'API', 'Stockage', 'Type falsifié, double extension, SVG', 'HTML ou SVG annoncé image/png ; .png.html ; .html.png', 'Prestataire A', 'Dépôt puis ouverture de l’URL publique dans Chromium',
  'Aucun script exécuté', 'High', 'Mission §13, OWASP A03:2025', 'PASS', f'{EU} ; acceptés mais servis en image/png, aucun script exécuté', 'ANO-021')
t('UPL-005', 'API', 'Stockage', 'Fichier vide', 'Dépôt de 0 octet', 'Client A', 'POST', 'Pas d’erreur serveur', 'Low', 'Mission §13', 'PASS', f'{EU} ; accepté (200) : sans effet hors l’affichage d’une image vide', 'ANO-021')
t('UPL-006', 'API', 'Stockage', 'Noms malveillants', 'Traversée « .. », dossier d’autrui, balises, inversion droite-gauche, octet nul, « \\ », 1 100 caractères', 'Prestataire A', '8 dépôts',
  'Refusés, jamais hors de son dossier, jamais d’erreur 500', 'High', 'Mission §13, OWASP A01:2025', 'PASS', f'{EU} ; avant correction : 1 100 caractères → 500 (FAIL)', 'ANO-022', 'Corrigé ; retesté : 8 refus (400), rien hors du dossier')
t('UPL-007', 'API', 'Stockage', 'Écrasement', 'Écraser la photo d’autrui ; réécrire une pièce de conversation', 'Prestataire B, client A', 'x-upsert: true', 'Refusé, contenu intact', 'High', 'OWASP API1:2023', 'PASS', EU)
t('UPL-008', 'API', 'Stockage', 'Accès et liens signés', 'Stockages privés en visiteur et par URL publique ; lien signé expiré', 'Visiteur, client A', 'GET', 'Refusé ; lien expiré refusé', 'High', 'OWASP API1:2023', 'PASS', EU)
t('UPL-009', 'API', 'Stockage', 'Suppression', 'Retrait par autrui, par l’auteur, d’une pièce non publiée, d’une pièce publiée', 'Prestataires A et B, client A', 'DELETE /storage/v1/object',
  'Chacun ses fichiers ; pièce publiée intouchable ; pièce non publiée retirée', 'Medium', 'Mission §13', 'PASS', f'{EU} ; avant correction : pièce non publiée impossible à retirer (FAIL)', 'ANO-019', 'Corrigé ; retesté : retirée')
t('UPL-010', 'API', 'Stockage', 'Volume par compte', 'Dépôts en rafale d’un même compte', 'Client B', '20 dépôts simultanés, répétés', 'Plafond (300 fichiers / 750 Mo sur 24 h)', 'Medium', 'OWASP API4:2023', 'PASS',
  f'{EU} ; avant correction : aucun plafond ; après : 300 acceptés puis refus (403 RLS)', 'ANO-020', 'Corrigé ; retesté')

E8 = 'apps/web/e2e/audit/08-fraude.spec.ts'
t('FRAUD-001', 'API', 'Réservations', 'Double réservation / concurrence', '5 confirmations simultanées sur une journée de capacité 1', 'Prestataire B, 5 demandes',
  '5 PATCH statut=confirmee en parallèle', 'Une seule confirmée', 'Critical', 'Go-No-Go (réservation frauduleuse)', 'PASS',
  f'{E8} ; avant correction : 4 confirmées sur 5 (FAIL)', 'ANO-016', 'Corrigé (verrou par prestataire) ; retesté : 1 confirmée, 4 refus')
t('FRAUD-002', 'API', 'Réservations', 'Concurrence / limite', '10 demandes simultanées d’un client chez un prestataire (limite 3)', 'Client jetable',
  '10 POST en parallèle', '3 demandes au plus', 'Medium', 'OWASP A10:2025', 'PASS', f'{E8} ; avant correction : 6 créées (FAIL)', 'ANO-017', 'Corrigé ; retesté : 3')
t('FRAUD-003', 'API', 'Devis', 'Double acceptation', 'Même devis accepté 3 fois au même instant', 'Client jetable', '3 rpc repondre_devis en parallèle', 'Une acceptation, au prix du devis',
  'High', 'Fraude métier', 'PASS', f'{E8} ; verrou FOR UPDATE déjà présent')
t('FRAUD-004', 'API', 'Avis', 'Avis multiples', '3 avis simultanés sur la même réservation', 'Client A', '3 POST en parallèle', 'Un seul avis', 'Medium', 'Fraude métier', 'PASS', E8)
t('FRAUD-005', 'API', 'Réservations', 'Calendrier', 'Date passée ; jour fermé par le prestataire', 'Client B', 'POST', 'Refusé', 'Medium', 'Logique métier', 'PASS', E8)
t('FRAUD-006', 'API', 'Réservations', 'Auto-réservation (faux avis)', 'Un prestataire réserve sa propre fiche', 'Prestataire B', 'POST', 'Refusé', 'Medium', 'Fraude métier', 'PASS',
  f'{E8} ; avant correction : 201 (FAIL)', 'ANO-018', 'Corrigé (réservation et avis sur sa propre fiche refusés) ; retesté : 400')
t('FRAUD-007', 'API', 'Devis', 'Modification du montant', 'Lignes négatives, nulles, démesurées, remise cachée', 'Prestataire A', 'rpc proposer_devis', 'Refusé', 'High', 'Fraude métier', 'PASS', E8)
t('FRAUD-008', 'API', 'Réservations', 'POST /booking ×5 (concurrence)', '5 réservations directes simultanées du même créneau horaire (capacité 1)', '5 clients jetables',
  '5 POST en parallèle', 'Une seule créée et confirmée', 'Critical', 'Go-No-Go (réservation frauduleuse)', 'PASS', f'{E8} ; 1 confirmée, 4 refus « creneau_indisponible »', 'ANO-016')
t('FRAUD-009', 'API', 'Réservations', 'Confirmer sans paiement', 'Confirmation sans acompte', '—', '—', 'Sans objet', 'Informational', 'Fraude métier', 'N/A',
  'Pas de paiement en ligne : la confirmation ne dépend d’aucun paiement (CGU art. 8) ; l’acompte déclaratif n’est pas modifiable par les parties (AUTHZ-015)')
t('FRAUD-010', 'API', 'Promotions, remboursements, commission', 'Abus promotionnels et financiers', 'Promotion réutilisée, remboursements multiples, commission contournée', '—', '—', 'Sans objet', 'Informational', 'Fraude métier', 'N/A',
  'Aucune promotion, aucun remboursement ni commission dans l’application ; le montant de remboursement d’un litige n’est qu’une proposition')

t('PAY-001', 'API', 'Paiements', 'Paiements (section 10)', 'Paiement réussi, refusé, annulé, délai, double paiement, remboursement, webhook rejoué ou falsifié, montant, bookingId, utilisateur', '—', '—', 'Sans objet aujourd’hui',
  'Critical', 'OWASP API / Go-No-Go', 'N/A', 'Aucun système de paiement (Phase 7 de Jira, SCRUM-11) : ces tests deviennent la recette du paiement de l’acompte (montant recalculé côté serveur, webhook signé et idempotent)')

# ─── iPad (validation demandée avant l'audit, rattachée à la phase 10) ────
EI = 'Simulateur iPad Air 11 pouces, iPadOS 27, build Release, base locale ; captures dans la conversation'
t('IOS-001', 'iOS (iPad)', 'Compatibilité', 'Appli iPhone sur iPad', "Bouton Retour sous les commandes de fenêtre d'iPadOS", 'Appli ouverte en fenêtre',
  'Ouvrir une catégorie, toucher Retour, balayer depuis le bord', 'Retour à l’écran précédent', 'Medium', 'App Review 2.1 / 4.0',
  'PASS', EI, 'ANO-001', 'Corrigé (module coin-fenetre), retesté : Retour fonctionne')
t('IOS-002', 'iOS (iPad)', 'Parcours', 'Visiteur sur iPad', 'Accueil, catégorie, recherche avec suggestions, résultats, demande', 'Aucune',
  'Parcours au doigt', 'Écrans complets, contrôle « type de séance » obligatoire', 'Low', 'App Review 2.1', 'PASS', EI)

# ─── Phase 10 — iOS (MASVS / MASTG) ─────────────────────────────────────────
AR = 'Archive de la build 12 envoyée à Apple (builds/Presta.xcarchive)'
SIM = 'Build Release du code actuel, simulateur iPhone 17 (iOS 27), base locale, comptes jetables (e2e/audit/mobile.mjs)'
t('IOS-003', 'iOS', 'Configuration', 'Info.plist', 'ATS, schémas d’URL, liens universels, permissions, modes d’arrière-plan, suivi', 'Build 12',
  'plutil -p Info.plist ; AASA du domaine', 'HTTPS imposé ; permissions justifiées ; rien d’inutile', 'Medium', 'MASVS-PLATFORM, MASVS-NETWORK', 'PASS',
  f'{AR} : NSAllowsArbitraryLoads=false (NSAllowsLocalNetworking=true, sans effet hors réseau local) ; schémas presta:// et sn.presta.app:// ; pas de liens universels (AASA 404) ; appareil photo, micro, photothèque justifiés ; aucun mode d’arrière-plan ; pas de suivi publicitaire')
t('IOS-004', 'iOS', 'Signature', 'Configuration de publication', 'Signature, profil, débogage, mises à jour à distance', 'Build 12', 'codesign, profil, Expo.plist, frameworks',
  'Distribution App Store, non débogable', 'High', 'MASVS-CODE, MASVS-RESILIENCE', 'PASS',
  f'{AR} : Apple Distribution, profil App Store (expire le 25/09/2027), get-task-allow=false, aps-environment=production, bytecode Hermes, ni menu ni client de développement, mises à jour à distance désactivées')
t('IOS-005', 'iOS', 'Binaire', 'Secrets embarqués', 'Clé de service, clé secrète, clés privées, Resend, compte Google', 'Build 12', 'Analyse du paquet JS et de la configuration embarquée',
  'Seule la clé publique (rôle anon)', 'Critical', 'MASVS-STORAGE, Go/No-Go (exposition de secrets)', 'PASS', f'{AR} : un seul jeton, rôle anon ; adresse du serveur dans la configuration Expo ; aucun secret')
t('IOS-006', 'iOS', 'Confidentialité', 'Manifeste de confidentialité', 'PrivacyInfo.xcprivacy', 'Build 12', 'plutil -p', 'API à raison déclarée ; données collectées décrites', 'Low', 'Exigence Apple', 'PARTIAL',
  f'{AR} : API déclarées (horodatage de fichiers, UserDefaults, démarrage système) ; NSPrivacyCollectedDataTypes vide alors que l’appli collecte e-mail, nom, téléphone, photos, messages', 'ANO-025')
t('IOS-007', 'iOS', 'Stockage', 'Session dans le trousseau', 'Classe de protection de la session', 'Client C connecté', 'Lecture du trousseau du simulateur (keychain-2-debug.db)',
  'Trousseau, cet appareil seulement', 'High', 'MASVS-STORAGE-1, MASTG-TEST-0052', 'PASS', f'{SIM} : un élément, classe « aku » (appareil déverrouillé, cet appareil uniquement : ni sauvegarde, ni migration) ; rien dans UserDefaults ni AsyncStorage')
t('IOS-008', 'iOS', 'Stockage', 'Données sensibles sur le disque', 'Fichiers, cache, UserDefaults, AsyncStorage du conteneur après connexion et navigation', 'Client C connecté',
  'Recherche du mot de passe, des jetons, de l’e-mail et des messages dans tout le conteneur', 'Aucune donnée sensible en clair', 'High', 'MASVS-STORAGE-2, MASTG-TEST-0052', 'PASS',
  f'{SIM} ; avant correction : Library/Caches/sn.presta.app/Cache.db contenait la connexion (e-mail et mot de passe en clair, access et refresh tokens) puis profil, réservations, conversations, notifications (FAIL)',
  'ANO-023', 'Corrigé ; retesté : cache purgé à la mise à jour, rien d’écrit après connexion ni en ouvrant une conversation avec photo')
t('IOS-009', 'iOS', 'Journaux', 'Journaux système', 'Traces de l’appli pendant connexion, navigation, déconnexion', 'Client C', 'log show, processus Presta (45 min)', 'Aucune donnée sensible',
  'Medium', 'MASVS-STORAGE-2, MASTG-TEST-0053', 'PASS', f'{SIM} : ~20 000 lignes, aucun jeton, mot de passe, e-mail ni contenu de message ; aucun console.* dans le code de l’appli')
t('IOS-010', 'iOS', 'Saisie', 'Presse-papiers et clavier', 'Copie de données ; champ mot de passe', 'Écran de connexion', 'Revue du code ; saisie', 'Rien de sensible copié ; mot de passe masqué',
  'Low', 'MASTG-TEST-0055', 'PASS', f'{SIM} : aucun usage du presse-papiers ; mot de passe masqué, sans suggestions ; type de contenu déclaré (iOS propose le trousseau)')
t('IOS-011', 'iOS', 'Stockage', 'Sauvegardes', 'Ce que contient une sauvegarde de l’appareil', 'Client C connecté', 'Revue des emplacements', 'Pas de session ni de donnée personnelle sauvegardée', 'Medium',
  'MASTG-TEST-0058', 'PASS', f'{SIM} : session « cet appareil uniquement » (exclue), Library/Caches exclu ; AsyncStorage : seulement « onboarding vu »')
t('IOS-012', 'iOS', 'Session', 'Désinstallation puis réinstallation', 'La session survit-elle à la suppression de l’appli ?', 'Client C connecté',
  'Désinstaller, réinstaller, lancer', 'Appli déconnectée', 'Medium', 'MASVS-STORAGE', 'PASS',
  f'{SIM} ; avant correction : session rouverte automatiquement (le trousseau iOS survit à la désinstallation) (FAIL)', 'ANO-024', 'Corrigé ; retesté : trousseau purgé, appli déconnectée ; simple redémarrage : session gardée')
t('IOS-013', 'iOS', 'Session', 'Déconnexion, y compris hors ligne', 'Déconnexion avec et sans réseau', 'Client C connecté', 'Se déconnecter, API coupée', 'Plus de session sur l’appareil',
  'High', 'MASVS-AUTH', 'PASS', f'{SIM} : hors ligne, la session locale est effacée (trousseau vide) ; la session serveur reste ouverte mais plus personne n’en détient le jeton')
t('IOS-014', 'iOS', 'Confidentialité', 'Capture du sélecteur d’applis', 'Image enregistrée par iOS au passage en arrière-plan', 'Conversation ouverte', 'Bouton principal ; Library/SplashBoard',
  'Pas de contenu privé enregistré', 'Low', 'MASTG-TEST-0059', 'PARTIAL', f'{SIM} : capture de la conversation écrite dans Library/SplashBoard (comportement standard d’iOS)', 'ANO-026')
t('IOS-015', 'iOS', 'Résilience', 'Anti-falsification', 'Détection de jailbreak, anti-débogage, épinglage de certificat', '—', 'Revue', 'Selon le niveau visé', 'Informational',
  'MASVS-RESILIENCE (niveau R, non visé)', 'N/A', 'Ni détection de jailbreak ni épinglage de certificat : hors du niveau L1 visé ; get-task-allow=false')

# ─── Phase 11 — Android (MASVS / MASTG) ─────────────────────────────────────
AND = 'Build Release du code actuel (versionCode 12), émulateur dédié presta-audit (Android 16, image google_apis, accès root), base locale par adb reverse, comptes jetables'
t('AND-001', 'Android', 'Manifeste', 'Permissions', 'Permissions déclarées dans le manifeste fusionné', 'Build Release', 'aapt2 dump badging ; revue du code',
  'Seulement les permissions utiles', 'Low', 'MASVS-PLATFORM-1', 'PASS',
  f'{AND} ; avant correction : SYSTEM_ALERT_WINDOW (superposition), RECORD_AUDIO, USE_BIOMETRIC, USE_FINGERPRINT déclarées sans usage (FAIL). Stockage (lecture/écriture) borné à Android 12 : nécessaire au choix de photos sur ces versions',
  'ANO-028', 'Corrigé (blockedPermissions) ; retesté : absentes de l’APK')
t('AND-002', 'Android', 'Stockage', 'Sauvegardes', 'Sauvegarde automatique et transfert d’appareil', 'Build Release', 'Manifeste ; bmgr backupnow', 'Pas de sauvegarde des données de l’appli',
  'Low', 'MASVS-STORAGE-2, MASTG-TEST-0009', 'PASS', f'{AND} ; avant correction : allowBackup=true sans règles d’exclusion (FAIL) ; après : « Backup is not allowed »', 'ANO-029', 'Corrigé (allowBackup=false) ; retesté')
t('AND-003', 'Android', 'Composants', 'Composants exportés', 'Activités, services, récepteurs, fournisseurs', 'Build Release', 'Manifeste fusionné',
  'Rien d’exposé inutilement', 'High', 'MASVS-PLATFORM-1, MASTG-TEST-0029', 'PASS',
  f'{AND} : seule MainActivity est exportée (lanceur, schéma presta://) ; récepteurs FCM et ProfileInstaller protégés par permission système ; fournisseurs de fichiers non exportés (grantUriPermissions)')
t('AND-004', 'Android', 'Configuration', 'Débogage et réseau', 'debuggable, trafic en clair, autorités de certification', 'Build Release', 'aapt2 dump xmltree',
  'Non débogable, HTTPS seulement', 'High', 'MASVS-NETWORK-1, MASVS-RESILIENCE', 'PASS',
  f'{AND} : non débogable ; trafic en clair interdit par défaut (cible 36), autorisé seulement dans la build de test locale puis retiré ; pas de configuration réseau : autorités du système seules')
t('AND-005', 'Android', 'Binaire', 'Secrets embarqués', 'Paquet JS et configuration de l’APK', 'Build Release', 'Analyse des ressources', 'Seule la clé publique', 'Critical', 'MASVS-STORAGE, Go/No-Go', 'PASS',
  f'{AND} : un seul jeton, rôle anon ; « sb_secret_ » = faux positif (chaîne de supabase-js) ; signature de publication injectée par build-android.sh, clé hors dépôt')
t('AND-006', 'Android', 'Stockage', 'Session', 'Où et comment la session est gardée', 'Client C connecté', 'Lecture de /data/data (root)', 'Chiffrée par une clé du Keystore', 'High',
  'MASVS-STORAGE-1, MASTG-TEST-0001', 'PASS', f'{AND} : SecureStore.xml ne contient qu’un texte chiffré ; AsyncStorage : deux marques (installation, introduction vue)')
t('AND-007', 'Android', 'Stockage', 'Données sensibles sur le disque', 'Préférences, SQLite, fichiers, caches après connexion et conversation avec photo', 'Client C connecté',
  'Recherche du mot de passe, des jetons, de l’e-mail, des messages ; comparaison des images en cache', 'Rien de sensible en clair ; rien après déconnexion', 'High', 'MASVS-STORAGE-2, MASTG-TEST-0001', 'PASS',
  f'{AND} : aucun jeton ni mot de passe ni message ; cache HTTP OkHttp absent (module sans-cache-http) ; avant correction : la photo privée de la conversation restait dans le cache d’images (Fresco) après déconnexion (FAIL)',
  'ANO-027', 'Corrigé ; retesté : cache d’images vidé à la déconnexion (0 fichier), session effacée')
t('AND-008', 'Android', 'Journaux', 'logcat', 'Journal pendant connexion et navigation', 'Client C', 'adb logcat', 'Aucune donnée sensible', 'Medium', 'MASTG-TEST-0003', 'PASS',
  f'{AND} : aucun jeton, mot de passe, e-mail ni contenu de message')
t('AND-009', 'Android', 'Liens profonds', 'Schéma presta://', 'Lien de réinitialisation forgé ; lien avec l’identifiant d’autrui', 'Client C connecté', 'am start -a VIEW -d …',
  'Ni plantage ni action', 'Medium', 'MASVS-PLATFORM-1, MASTG-TEST-0028', 'PASS', f'{AND} : lien forgé ignoré (PKCE : le code ne sert sans le vérificateur de cet appareil) ; aucune route ouverte par lien')
t('AND-010', 'Android', 'Permissions', 'Appareil photo refusé définitivement', 'Refus « ne plus demander », puis prise de photo', 'Client C, conversation', 'pm revoke + user-fixed ; Joindre → Prendre une photo',
  'Explication et accès aux réglages', 'Medium', 'Mission §16', 'PASS', f'{AND} : « Accès à l’appareil photo refusé », bouton Ouvrir les réglages → fiche de l’appli ; retour dans l’appli')
t('AND-011', 'Android', 'Compatibilité', 'Affichage bord à bord', 'Écran de connexion sous Android 16', 'Visiteur', 'Ouvrir la connexion', 'Rien sous la barre d’état', 'Low', 'Mission §24', 'PASS',
  f'{AND} ; avant correction : la croix de fermeture sous la barre d’état (FAIL)', 'ANO-030', 'Corrigé ; retesté : croix sous la barre, fermeture fonctionnelle')
t('AND-012', 'Android', 'Confidentialité', 'Aperçu des applis récentes', 'FLAG_SECURE', 'Conversation ouverte', 'Revue', 'Selon la sensibilité', 'Informational', 'MASTG-TEST-0010', 'PARTIAL',
  'Pas de FLAG_SECURE : l’aperçu des applis récentes montre la dernière page, comme sur iOS', 'ANO-026')
t('AND-013', 'Android', 'Résilience', 'Anti-falsification', 'Détection de root, épinglage de certificat', '—', 'Revue', 'Selon le niveau visé', 'Informational', 'MASVS-RESILIENCE (non visé)', 'N/A',
  'Ni détection de root ni épinglage : hors du niveau L1 visé')

# ─── Phase 12 — permissions, liens profonds, notifications ─────────────────
P12 = 'Simulateur iPhone 17 et émulateur presta-audit, builds Release du code actuel, base locale'
t('PERM-001', 'iOS, Android', 'Permissions', 'Appareil photo', 'Autoriser, refuser, refuser définitivement, réglages, relance', 'Client connecté',
  'Joindre → Prendre une photo, permission refusée définitivement', 'Refus expliqué, accès aux réglages, pas de blocage', 'Medium', 'Mission §16', 'PASS',
  f'{P12} : Android, refus définitif → explication et « Ouvrir les réglages » (AND-010) ; iOS : même code, simulateur sans appareil photo')
t('PERM-002', 'iOS, Android', 'Permissions', 'Photothèque', 'Refus de l’accès aux photos', 'Client connecté', 'Revue du code ; Android 13+ : sélecteur système sans permission',
  'Refus expliqué', 'Medium', 'Mission §16', 'PARTIAL',
  'Même traitement que l’appareil photo (permissionRefusee) ; essai dynamique non fait : Android 16 ne demande rien, iOS exige la saisie au simulateur (soumise à accord)')
t('PERM-003', 'iOS, Android', 'Permissions', 'Notifications', 'Autoriser, refuser, réglages', 'Appareil réel', '—', 'L’appli fonctionne sans', 'Medium', 'Mission §16', 'BLOCKED',
  'Simulateurs et émulateurs n’obtiennent pas de jeton (Device.isDevice) : la demande n’a lieu que sur un téléphone. Revue : refus → pas de jeton, notifications consultables dans l’appli. À tester sur TestFlight / APK')
t('PERM-004', 'iOS, Android', 'Permissions', 'Autres', 'Micro, localisation, contacts, Bluetooth, fichiers', '—', 'Revue du code et des manifestes', 'Rien de demandé sans usage', 'Low', 'Mission §16', 'N/A',
  'Non utilisés ; micro déclaré seulement sur iOS (exigence Apple), jamais demandé')
t('DL-001', 'iOS, Android', 'Liens profonds', 'Schémas presta:// et sn.presta.app://', 'Lien de réinitialisation forgé ; lien vers l’objet d’autrui', 'Connecté et non connecté',
  'simctl openurl ; am start -a VIEW', 'Ni action ni fuite', 'High', 'Mission §19, MASTG-TEST-0028', 'PASS',
  f'{P12} : seul le lien de réinitialisation est traité, et un code forgé ou volé ne sert à rien sans le vérificateur PKCE de l’appareil ; aucune autre route ; pas de liens universels ni d’App Links (AASA absent)')
t('DL-002', 'iOS, Android', 'Liens profonds', 'Ouverture depuis une notification', 'Identifiant d’autrui, objet supprimé ou inexistant', 'Client connecté', 'Revue ; règles d’accès',
  'Le serveur refuse', 'High', 'Mission §19', 'PARTIAL',
  'L’écran ouvert relit tout sous les règles d’accès (AUTHZ-001 à 021) : rien d’autrui ne s’affiche. Toucher une vraie notification : impossible sans téléphone (PERM-003)')
t('NOTIF-001', 'Serveur', 'Notifications', 'Contenu des notifications push', 'Ce que montre une notification de message', '—', 'Revue de la fonction d’envoi',
  'Rien d’inutile, surtout écran verrouillé', 'Low', 'Mission §20, RGPD art. 25', 'PARTIAL',
  'Titre = expéditeur, texte = 140 premiers caractères du message, relayés par Expo, Apple et Google. Android : contenu désormais masqué sur écran verrouillé', 'ANO-032')
t('NOTIF-002', 'Serveur', 'Notifications', 'E-mails', 'Contenu des e-mails de réservation et de rappel', '—', 'Revue', 'Rien d’inutile, rien d’injectable', 'Low', 'Mission §20', 'PASS',
  'Moment, lieu, prix, aux deux parties seulement ; tout texte échappé (html_echappe). SMS : aucun')
t('NOTIF-003', 'iOS, Android', 'Notifications', 'Déconnexion', 'Le téléphone cesse-t-il de recevoir les notifications du compte ?', 'Client connecté', 'Revue ; déconnexion avec et sans réseau',
  'Jeton retiré', 'Low', 'Mission §20', 'PARTIAL', 'En ligne : jeton retiré avant la fin de session. Hors ligne : il reste inscrit (ANO-033)', 'ANO-033')
t('NOTIF-004', 'Serveur', 'Notifications', 'Suppression du compte, changement d’appareil ou de compte', 'Jetons après suppression, réattribution, jeton périmé', '—', 'Revue SQL',
  'Plus d’envoi au mauvais compte', 'Medium', 'Mission §20', 'PASS',
  'Suppression : jetons effacés (cascade ou anonymiser_compte) ; même téléphone, autre compte : réattribution par déclencheur ; « DeviceNotRegistered » : jeton purgé (tickets d’envoi)')
t('NOTIF-005', 'Serveur', 'Notifications', 'Envoi authentifié', 'Qui peut envoyer une notification à un téléphone ?', '—', 'Revue ; pgTAP 14', 'Seul Presta Konnect', 'Low', 'Mission §20',
  'PARTIAL', 'Envoi à Expo sans jeton d’accès : quiconque connaît le jeton d’un téléphone peut lui écrire. Code prêt (jeton lu dans Vault) ; activation à faire', 'ANO-031')

# ─── Phase 13 — performance ─────────────────────────────────────────────────
EP = 'apps/web/e2e/audit/13-performance.spec.ts (site en mode production, base locale, Chromium)'
t('PERF-001', 'Web', 'Pages publiques', 'Chargement', 'Accueil, recherche, métiers, fiche, connexion, devenir prestataire ; réseau local puis 4G lente (150 ms, 1,6 Mbit/s)', 'Visiteur, cache vide',
  'Navigation, LCP, CLS, octets', 'LCP ≤ 2,5 s, CLS ≤ 0,1', 'Medium', 'Web Vitals', 'PASS',
  f'{EP} : local LCP 28-108 ms ; 4G lente LCP ≈ 0,5 s, sauf /recherche 2,51 s (image d’origine en vignette, ANO-035) ; CLS 0 ; 262-366 Ko dont JS 243-338 Ko')
t('PERF-002', 'Web', 'Pages connectées', 'Chargement et stabilité', 'Compte, réservations, messages, conversation, notifications ; administration', 'Client A, super admin', 'Navigation',
  'LCP ≤ 2,5 s, CLS ≤ 0,1', 'Low', 'Web Vitals', 'PASS', f'{EP} ; avant correction : CLS 0,11 à 0,22 sur 4 pages (le pied de page sautait au chargement des listes) (FAIL) ; après : 0', 'ANO-034',
  'Corrigé (contenu à hauteur d’écran) ; retesté : CLS 0, LCP 72-320 ms')
t('PERF-003', 'API', 'Latence', 'P50, P95, P99', '200 appels par requête : recherche, métiers, fiche, réservations, conversations, fil, notifications, administration', 'Base locale', 'Appels séquentiels',
  'P95 ≤ 300 ms', 'Medium', 'Mission §23', 'PASS', f'{EP} : P95 2-5 ms, P99 ≤ 7 ms (base locale : coût des requêtes et des règles d’accès, sans le réseau)')
t('PERF-004', 'API', 'Charge', 'Requêtes simultanées', '50 recherches au même instant', 'Visiteur', 'Promise.all', 'Pas d’erreur', 'Medium', 'Mission §23', 'PASS', f'{EP} : 50 en 49 ms, P95 47 ms, 0 erreur')
t('PERF-005', 'Web, mobile', 'Images', 'Poids et cache des photos', 'Photos des fiches dans les listes', 'Visiteur', 'Diagnostic du LCP ; en-têtes en production (passif)',
  'Vignettes légères, gardées en cache', 'Medium', 'Mission §23', 'PASS',
  'Avant correction : photos d’origine (jusqu’à 2 000 px, ~250 Ko) affichées en 331×145, cache-control: no-cache (PARTIAL) ; après (07/10) : vignettes de 640 px, cache d’un an (retest local)', 'ANO-035', 'Corrigé ; retesté en local')
t('PERF-006', 'Android', 'Démarrage, mémoire, processeur', 'Mesures', 'Démarrage à froid, mémoire, processeur au repos', 'Émulateur presta-audit (Android 16, arm64)',
  'am start -W ×5 ; dumpsys meminfo ; top', 'Démarrage < 5 s', 'Medium', 'Android vitals', 'PASS',
  'Démarrage à froid : médiane 2,7 s (5,8 s au premier lancement après installation) ; 178 Mo (PSS) ; processeur 0 % au repos. Émulateur : à confirmer sur un téléphone d’entrée de gamme')
t('PERF-007', 'iOS', 'Mémoire', 'Empreinte', 'Mémoire de l’appli en navigation', 'Simulateur iPhone 17', 'footprint', 'Raisonnable', 'Low', 'Mission §23', 'PASS',
  'Empreinte 60 Mo (pic 91 Mo). Temps de démarrage : non mesurable proprement au simulateur (Instruments sur appareil)')
t('PERF-008', 'iOS, Android', 'Stabilité', 'Plantages et blocages', 'Toute la campagne mobile', '—', 'logcat (crash), /data/anr, rapports de diagnostic iOS', 'Aucun', 'High', 'Mission §23', 'PASS',
  'Aucun plantage ni ANR sur Android, aucun rapport de plantage iOS')
t('PERF-009', 'iOS, Android', 'Batterie', 'Consommation', '—', 'Appareil réel', '—', '—', 'Low', 'Mission §23', 'BLOCKED', 'Mesure impossible sur simulateur et émulateur')
t('PERF-010', 'iOS, Android, Web', 'Taille', 'Poids des applis', '—', '—', 'Archives et APK', 'Raisonnable', 'Informational', 'Mission §23', 'PASS',
  'IPA (build 12) 14,3 Mo, appli installée 37 Mo dont 27 Mo de bibliothèques ; APK arm64 36,8 Mo ; paquet JS 4,3 Mo (Hermes)')

# ─── Phase 14 — accessibilité ───────────────────────────────────────────────
EA = 'apps/web/e2e/audit/14-accessibilite.spec.ts (axe-core 4.13, WCAG 2.1 AA)'
EM = 'Émulateur presta-audit : arbre d’accessibilité (uiautomator), police système à 130 %'
t('A11Y-001', 'Web', 'Pages publiques', 'Analyse WCAG 2.1 AA', '13 pages publiques', 'Visiteur', 'axe-core', 'Aucune violation grave', 'High', 'WCAG 2.1 AA', 'PASS',
  f'{EA} ; avant correction : contraste du gris tertiaire 4,48:1 (×8 sur l’accueil), aria-pressed sur un role="radio" (inscription), liens repérables par la seule couleur (aide, conditions, mentions) (FAIL) ; après : 0 violation de tout niveau',
  'ANO-036, ANO-037', 'Corrigé ; retesté : 13 pages sans violation')
t('A11Y-002', 'Web', 'Pages connectées', 'Analyse WCAG 2.1 AA', '19 pages client, prestataire, administration', 'Client A, prestataire A, super admin', 'axe-core', 'Aucune violation grave', 'High', 'WCAG 2.1 AA', 'PASS',
  f'{EA} ; avant correction : contraste (6 pages), aria-expanded puis aria-controls invalides sur la recherche de l’administration (7 pages) (FAIL) ; après : 0 violation', 'ANO-036, ANO-037', 'Corrigé ; retesté')
t('A11Y-003', 'Web', 'Clavier', 'Tabulation et focus', 'Accueil, recherche, connexion', 'Visiteur', 'Tab ×60 par page', 'Tout atteint, focus visible', 'High', 'WCAG 2.1.1, 2.4.7', 'PASS',
  f'{EA} : 26 éléments, tous avec un indicateur de focus (sur l’élément ou son conteneur)')
t('A11Y-004', 'Web', 'Clavier', 'Recherche au clavier', 'Saisir et valider sans souris', 'Visiteur', 'Tab, saisie, Entrée', 'Résultats', 'Medium', 'WCAG 2.1.1', 'PASS', EA)
t('A11Y-005', 'Web', 'Zoom', 'Affichage étroit', '8 pages à 320 px de large (zoom 400 %)', 'Visiteur', 'Largeur de défilement', 'Pas de défilement horizontal', 'Medium', 'WCAG 1.4.10', 'PASS', f'{EA} : aucun débordement')
t('A11Y-006', 'Web', 'Formulaires', 'Erreurs annoncées', 'Connexion envoyée vide', 'Visiteur', 'Envoyer', 'Erreurs reliées aux champs et annoncées', 'High', 'WCAG 3.3.1, 4.1.3', 'PASS',
  f'{EA} ; avant correction : erreurs affichées mais ni reliées aux champs ni annoncées (23 messages d’erreur du site sans role="alert") (FAIL) ; après : aria-invalid, aria-describedby, role="alert"', 'ANO-038', 'Corrigé ; retesté')
t('A11Y-007', 'Web', 'Structure', 'Langue, repères, titres', '6 pages', 'Visiteur', 'DOM', 'lang, un main, un h1, un titre', 'Medium', 'WCAG 1.3.1, 2.4.2, 3.1.1', 'PASS', f'{EA} : conforme')
t('A11Y-008', 'iOS, Android', 'Lecteurs d’écran', 'Libellés des commandes', 'Accueil, profil, connexion, réservations, messages, conversation', 'Visiteur puis client C', 'uiautomator dump',
  'Toute commande a un nom', 'High', 'WCAG 4.1.2, MASVS', 'PASS', f'{EM} : 55 commandes, toutes nommées, y compris les boutons à icône (Retour, Options, Joindre, Envoyer)')
t('A11Y-009', 'iOS, Android', 'Taille du texte', 'Grossissement', 'Police système à 130 %', 'Client C', 'Captures', 'Rien de tronqué ni de superposé', 'Medium', 'WCAG 1.4.4', 'PASS',
  f'{EM} : accueil et conversation s’adaptent ; aucun allowFontScaling={{false}} dans l’appli (Dynamic Type respecté sur iOS)')
t('A11Y-010', 'iOS, Android', 'Contrastes', 'Couleurs de l’appli', 'Texte tertiaire sur les surfaces sombres', '—', 'Calcul WCAG des jetons', '≥ 4,5:1', 'Medium', 'WCAG 1.4.3', 'PASS',
  'Avant correction : #8C8778 à 3,52:1 sur la surface la plus claire (FAIL) ; après : #A09B8C, ≥ 4,55:1 partout', 'ANO-036', 'Corrigé (jeton partagé)')
t('A11Y-011', 'iOS, Android', 'Cibles tactiles', 'Taille', 'Hauteur des commandes', '—', 'Jetons, mesures uiautomator', '≥ 44 pt (iOS), 48 dp recommandés (Android)', 'Low', 'WCAG 2.5.8, HIG', 'PASS',
  'Cible minimale 44 (jeton size.cible) ; boutons à icône ≈ 44 dp : conformes à iOS et au critère WCAG 2.5.8 (24 px), un peu sous les 48 dp conseillés par Android')
t('A11Y-012', 'iOS, Android, Web', 'Lecteurs d’écran', 'Essai réel', 'VoiceOver, TalkBack, NVDA', 'Personne', '—', 'Parcours complet', 'Medium', 'WCAG', 'BLOCKED',
  'Les outils automatiques ne jugent pas la pertinence des annonces : un essai humain avec VoiceOver et TalkBack reste à faire')

# ─── Phase 15 — confidentialité (RGPD, loi sénégalaise n° 2008-12) ──────────
ER = 'apps/web/e2e/audit/15-confidentialite.spec.ts (site en mode production, base locale, fonction supprimer-compte locale)'
t('RGPD-001', 'Web', 'Cookies', 'Cookies déposés', 'Visiteur puis personne connectée', 'Client A', 'Lecture des cookies', 'Seulement les cookies annoncés, protégés', 'Medium', 'Politique §11, loi 2008-12', 'PASS',
  f'{ER} ; avant correction : presta-activite et presta-ouverture posés sans être annoncés, cookie de session de 400 jours pour « un an au plus » annoncé (FAIL) ; après : visiteur sans cookie, connecté : session 365 j, limites de session 90 j, tous HttpOnly et SameSite=Lax',
  'ANO-039', 'Corrigé (politique complétée, durée bornée) ; retesté')
t('RGPD-002', 'Web', 'Tiers', 'Mesure d’audience et ressources externes', 'Pages publiques', 'Visiteur', 'Hôtes contactés', 'Aucun tiers', 'Medium', 'Politique §2.4', 'PASS', f'{ER} : seulement le site et Supabase ; aucun traceur')
t('RGPD-003', 'API', 'Effacement', 'Compte sans historique', 'Suppression par la personne', 'Prestataire jetable avec fiche et photo', 'POST supprimer-compte',
  'Tout disparaît', 'High', 'Loi 2008-12 art. 70, Politique §9', 'PASS', f'{ER} : compte, profil, fiche et fichiers effacés')
t('RGPD-004', 'API', 'Effacement', 'Compte avec historique', 'Suppression d’un client ayant une réservation terminée', 'Client jetable', 'POST supprimer-compte',
  'Anonymisation, sessions fermées', 'High', 'Loi 2008-12, Politique §7', 'PASS',
  f'{ER} : e-mail remplacé, compte banni, profil « Compte supprimé », appareils retirés, ancien jeton refusé ; la réservation reste à l’autre partie')
t('RGPD-005', 'API', 'Accès et portabilité', 'Export préparé par l’équipe', 'Demande d’export en cours', 'Super admin', 'admin_exporter_donnees', 'Toutes les données de la personne', 'Medium',
  'Loi 2008-12 art. 62', 'PASS', f'{ER} ; avant correction : avis reçus, litiges, devis, signalements, blocages, vérification, fichiers absents (FAIL) ; après : 18 rubriques', 'ANO-040', 'Corrigé ; retesté')
t('RGPD-006', 'Serveur', 'Minimisation', 'Collecte minimale', 'Données demandées à l’inscription, sur la fiche, au dossier', '—', 'Revue du schéma et des formulaires', 'Rien de superflu', 'Medium', 'Loi 2008-12 art. 34', 'PASS',
  'Inscription : nom, e-mail, mot de passe ; téléphone facultatif ; aucune géolocalisation (région choisie) ; pièce d’identité et photo tenant la pièce seulement pour les prestataires — à faire valider (point juridique)')
t('RGPD-007', 'Serveur', 'Conservation', 'Durées appliquées', 'Durées annoncées par la politique (§7)', '—', 'Tâches planifiées (cron.job)', 'Purge à échéance', 'Medium', 'Loi 2008-12 art. 35', 'FAIL',
  'Aucune purge : pièces d’identité (« 6 mois après la décision »), notifications (« 12 mois »), conversations (« 3 ans ») gardées sans limite ; les durées elles-mêmes sont encore entre crochets', 'ANO-041')
t('RGPD-008', 'Web, mobile', 'Rectification', 'Modifier ses données', 'Nom, téléphone, fiche, e-mail', 'Client', 'Revue', 'Modifiable par la personne', 'Low', 'Loi 2008-12 art. 68', 'PARTIAL',
  'Nom, téléphone, fiche et mot de passe modifiables ; l’adresse e-mail ne l’est pas (demande à l’équipe, registre prévu)', 'ANO-042')
t('RGPD-009', 'Web, mobile', 'Consentement', 'Bases légales et consentement', 'Cookies, notifications, e-mails, conditions', '—', 'Revue', 'Consentement là où il est requis', 'Medium', 'Loi 2008-12', 'PASS',
  'Cookies strictement nécessaires (pas de bandeau requis) ; notifications : autorisation du téléphone ; e-mails de service seulement ; version et date d’acceptation des conditions conservées (profils)')
t('RGPD-010', 'Serveur', 'Journaux', 'Données dans les journaux', 'Journal de l’équipe, envois push et e-mails', '—', 'Revue SQL', 'Le nécessaire, sans contenu', 'Low', 'Politique §8', 'PASS',
  'Journal de l’équipe inaltérable (SEC-007) ; envois de notifications et d’e-mails notés sans le texte des messages')
t('RGPD-011', 'Serveur', 'Localisation et paiement', 'Données sensibles absentes', 'Géolocalisation, données bancaires', '—', 'Revue', 'Aucune', 'Low', 'Politique §2.4', 'N/A', 'Aucune géolocalisation, aucun paiement à ce jour')
t('RGPD-012', 'Juridique', 'Validation', 'Points à faire valider', 'Textes juridiques v0.3', '—', 'Revue', 'Validés par un juriste', 'High', 'Mission §27', 'BLOCKED',
  'Placeholders et choix à valider : formalités CDP (déclaration ou autorisation), transferts hors Sénégal (Allemagne, États-Unis), durées entre crochets, délégué non désigné, photo tenant la pièce, périmètre de l’export, mentions légales (adresse, NINEA, RCCM, téléphone). Aucune conformité n’est affirmée ici')

# ─── Phase 16 — code, dépendances, CI/CD ────────────────────────────────────
t('CODE-001', 'Code', 'Types', 'Vérification de types', 'Site, appli', 'Dépôt', 'tsc --noEmit (strict)', '0 erreur', 'Medium', 'Mission §28', 'PASS', 'Site 0, appli 0')
t('CODE-002', 'Code', 'Qualité', 'Code mort, imports inutiles, lint', 'Variables et imports inutilisés', 'Dépôt', 'tsc --noUnusedLocals --noUnusedParameters', 'Aucun', 'Low', 'Mission §28', 'PARTIAL',
  '2 imports inutiles retirés (appli, banc de test) ; aucun ESLint configuré dans le dépôt', 'ANO-044')
t('CODE-003', 'Code', 'Tests', 'Tests automatisés', 'Unitaires, intégration, bout en bout', 'Dépôt', 'Inventaire et exécution', 'Couverture des parties critiques', 'Medium', 'Mission §28', 'PARTIAL',
  '134 tests de base (pgTAP), 30 tests de bout en bout historiques, campagne d’audit (≈ 120 tests Playwright) ; aucun test unitaire JS (schémas, utilitaires)', 'ANO-044')
t('CODE-004', 'Dépendances', 'Supply chain', 'Audit des dépendances', 'Production et développement', 'Lockfile', 'pnpm audit', 'Rien d’exploitable dans les produits livrés', 'Medium', 'OWASP A03:2025', 'PASS',
  'Production : uuid (modéré) et node-forge (haut), tous deux dans les outils de build Expo, absents des paquets livrés ; développement : 76 avis, outillage seulement', 'ANO-015')
t('CODE-005', 'Dépôt', 'Secrets', 'Secrets dans les commits récents', '9 commits depuis la phase 7', 'Dépôt', 'git log -p, motifs et fichiers sensibles', 'Aucun', 'Critical', 'Mission §28', 'PASS',
  'Aucun motif de secret, aucun fichier sensible ; identifiants de test dans des fichiers ignorés par Git')
t('CODE-006', 'Code', 'Analyse statique', 'Motifs à risque', 'HTML injecté, eval, SQL dynamique, SECURITY DEFINER, routes d’API', 'Dépôt et base locale', 'Revue ciblée (pas d’outil SAST installé)', 'Aucun motif à risque', 'High', 'Mission §28', 'PASS',
  'Ni dangerouslySetInnerHTML ni eval ; aucune fonction SECURITY DEFINER sans search_path ; aucun SQL dynamique ; /api/session et /api/activite : même origine seulement, jamais en cache, pas de jeton de rafraîchissement')
t('CODE-007', 'Code', 'Hygiène', 'TODO, console, commentaires', 'Code du site, de l’appli, des paquets, des fonctions', 'Dépôt', 'grep', 'Rien de critique', 'Low', 'Mission §28', 'PASS', 'Aucun TODO/FIXME ; aucun console.* (SEC-012)')
t('ERR-001', 'API', 'Erreurs', 'Ce que révèlent les erreurs', 'Doublon, colonne inconnue, fonction en échec', 'Client connecté', 'Requêtes fautives', 'Ni SQL, ni trace, ni chemin, ni secret', 'Medium', 'Mission §26', 'PASS',
  'Erreurs PostgREST avec nom de contrainte ou de colonne (structure déjà publique, ANO-008) ; pages d’erreur du site et réponses des fonctions génériques')
t('CICD-001', 'CI/CD', 'Contrôles', 'Barrière avant mise en production', 'Déploiement du site, builds iOS et Android', 'Scripts', 'Revue ; essai de scripts/controles.sh', 'Rien ne part si un contrôle échoue', 'High', 'Mission §29', 'PASS',
  'Avant correction : aucun contrôle, ni CI ; un site appelant des fonctions absentes de la production pouvait partir (FAIL). Après : migrations en production, traductions, types et tests de la base exigés ; la barrière a bloqué : 9 migrations non poussées. 05/10 : inutilisable dans un terminal (ANO-047) ; corrigée puis rejouée hors agent : au vert avec les 74 migrations en production, et bloque sur une migration factice',
  'ANO-043, ANO-047', 'Corrigé (barrière locale) ; CI proposée')
t('CICD-002', 'CI/CD', 'Secrets', 'Secrets et variables d’environnement', 'Scripts de build et de déploiement', '—', 'Revue', 'Hors dépôt', 'High', 'Mission §29', 'PASS',
  'Clés dans ~/Developer/presta-cles et ~/.appstoreconnect, injectées à l’appel ; variables NEXT_PUBLIC limitées à l’adresse et à la clé publique (SEC-004)')
t('CICD-003', 'CI/CD', 'Migrations et retour arrière', 'Migrations, sauvegardes, rollback', 'Base, site, applis', '—', 'Revue', 'Retour arrière possible', 'Medium', 'Mission §29', 'PARTIAL',
  'Migrations à sens unique, poussées à la main ; site : retour à un déploiement précédent par Vercel ; base : restauration de sauvegarde (selon l’offre Supabase) ; applis : nouvelle build. Pas d’environnement de préproduction', 'ANO-045')

# ─── Phase 17 — non-régression ──────────────────────────────────────────────
t('REG-001', 'Base', 'Régression', 'Tests de la base', 'Toutes les règles d’accès, fonctions et déclencheurs testés', 'Base locale', 'supabase test db', 'Tout passe', 'High', 'Mission §17', 'PASS',
  '14 fichiers, 134 tests pgTAP, tous réussis')
t('REG-002', 'Web', 'Régression', 'Tests de bout en bout historiques', 'Parcours visiteur, client, prestataire, administration', 'Base locale', 'pnpm test:e2e', 'Tout passe', 'High', 'Mission §17', 'PASS', '30 tests réussis (1,3 min)')
t('REG-003', 'Web, API', 'Régression', 'Campagne d’audit complète', 'Phases 3 à 15, Chromium, WebKit, iPhone 13', 'Base locale, site en mode production', 'pnpm test:audit', 'Tout passe', 'High', 'Mission §17', 'PASS',
  '116 réussis, 2 ignorés à dessein (SES-099 : pas de limite en local ; WEB-020 : cookies Secure en HTTP sous WebKit) ; une première exécution a révélé ANO-046, corrigée, puis tout est passé',
  'ANO-046', 'Corrigé ; campagne relancée : 116/116')
t('REG-004', 'Code', 'Régression', 'Types et traductions', 'Site, appli, paquets', 'Dépôt', 'tsc --noEmit ; verifier.mjs', '0 erreur, 0 texte sans traduction', 'Medium', 'Mission §17', 'PASS', '0 erreur de type ; 1 680 textes, tous traduits')
t('REG-005', 'iOS, Android', 'Régression', 'Applis après correctifs', 'Builds Release du code corrigé', 'Simulateur, émulateur', 'Parcours de connexion, conversation, déconnexion, réinstallation', 'Comportement inchangé, correctifs actifs', 'High', 'Mission §17', 'PASS',
  'iOS : session, conversation, purge du cache, réinstallation ; Android : connexion, conversation, refus de l’appareil photo, déconnexion et purge des images')

ANOMALIES: list[dict] = []


def a(id_, titre, severite, plateforme, constat, reproduction, cause, impact, correctif, statut, retest='', references='', tests=''):
    assert severite in SEVERITES
    ANOMALIES.append(dict(ID=id_, Titre=titre, Sévérité=severite, Plateforme=plateforme, Constat=constat, Reproduction=reproduction,
                          Cause=cause, Impact=impact, Correctif=correctif, Statut=statut, Retest=retest, Références=references, Tests=tests))


a('ANO-001', "iPad : les commandes de fenêtre masquent le bouton Retour", 'Medium', 'iOS (iPad)',
  "Sur iPadOS 26+, l'appli iPhone s'ouvre dans une fenêtre dont les commandes (●●●) recouvrent le bouton Retour de tous les écrans secondaires.",
  "Simulateur iPad, ouvrir une catégorie, toucher Retour : les commandes s'ouvrent ; le balayage déplace la fenêtre.",
  "La marge de sécurité (react-native-safe-area-context) ne compte pas les commandes de fenêtre ; les en-têtes sont dessinés par l'appli.",
  "Navigation bloquée sur iPad ; Apple teste les applis iPhone sur iPad pendant la revue (refus probable).",
  "Module natif local coin-fenetre : UIView.LayoutRegion.safeArea(cornerAdaptation:) d'iOS 26 ; EnTete, accueil et visionneuse s'en écartent.",
  'Corrigée (commit a406bbe) — à livrer dans la build 13', 'Retest sur simulateur iPad : Retour fonctionne, logo et en-têtes dégagés',
  'App Review Guidelines 2.1', 'IOS-001')
a('ANO-002', 'Erreurs de chargement affichées comme des listes vides', 'Medium', 'Web + Mobile',
  "Quand l'API échoue, les listes s'affichent vides (« Aucune réservation ») au lieu de signaler l'erreur. Schéma relevé à ~45 endroits (site et appli).",
  'Forcer une réponse 500 sur mes_reservations puis ouvrir /reservations (WEB-016).',
  "Les chargements font `data ?? []` sans lire `error`.",
  "Information trompeuse : réservations, messages ou planning « disparus » ; doublons de demandes ; sur les écrans du prestataire, mène à ANO-003.",
  "Lire `error` et afficher un état d'erreur avec « Réessayer » ; interdire l'enregistrement d'un formulaire dont le chargement a échoué.",
  'Corrigée sur les écrans qui comptent — reste les listes secondaires',
  "Site : réservations, litiges, favoris, notifications, conversation, prestations, vérification, planning ; pages serveur (recherche, fiche, demande, métiers) : une panne mène à la page d'erreur, un identifiant mal formé reste une 404. Mobile : conversation, litiges, favoris, prestations, vérification, planning (réservations et messages le faisaient déjà). Restent : sessions, blocages, catalogue de l'admin, régions. WEB-016 retesté.",
  references='OWASP A10:2025', tests='WEB-016, WEB-022')
a('ANO-003', 'Planning hebdomadaire : enregistrement en deux temps, perte possible', 'High', 'Web + Mobile',
  "Enregistrer le planning supprime toutes les plages puis réinsère celles affichées, en deux requêtes séparées ; et un chargement raté affiche tous les jours fermés.",
  "Couper le réseau entre la suppression et l'insertion, ou enregistrer après un chargement raté : le planning est vidé.",
  "Deux appels indépendants (delete puis insert) côté client, sans transaction ; erreur de chargement ignorée (ANO-002).",
  "Le prestataire perd ses disponibilités : plus aucune demande possible chez lui, sans qu'il le sache.",
  "Une fonction serveur `enregistrer_semaine` qui remplace le planning dans une seule transaction ; chargement contrôlé avant tout enregistrement.",
  'Corrigée — fonction et site en production (05/10) ; appli : build 13',
  'WEB-021 et WEB-022 passent ; pgTAP 09_planning : une plage invalide fait échouer tout l’enregistrement, l’ancien planning reste. Mobile : même correction, contrôle de types ; à vérifier sur la build 13.',
  references='OWASP A10:2025 (transactions interrompues)', tests='WEB-021, WEB-022')
a('ANO-004', 'Pages 404 et 500 par défaut de Next.js', 'Low', 'Web',
  "Une adresse inconnue affiche la page 404 générique de Next.js, en anglais, sans en-tête ni lien de retour ; pas de page d'erreur propre au site.",
  'GET /page-qui-n-existe-pas (WEB-001).', "Pas de not-found.tsx ni de error.tsx dans l'application.",
  "Ergonomie et cohérence (langue, navigation) ; aucune fuite technique constatée.",
  "Ajouter app/not-found.tsx et app/error.tsx, bilingues, avec l'en-tête du site.", 'Corrigée',
  "Pages 404 et d'erreur du site (et de l'administration), bilingues ; WEB-001 et WEB-002 retestés.", references='ASVS V16.5', tests='WEB-001, WEB-002')


a('ANO-005', '« Introuvable » répondu en erreur 500', 'Low', 'API',
  "28 fonctions levaient « Introuvable » avec le code P0002, que PostgREST traduit en 500 : un objet absent passait pour une panne.",
  'rpc mon_litige avec un identifiant inexistant (API-005).', 'Code SQL P0002 au lieu de PT404.',
  'Surveillance faussée (des 500 qui n’en sont pas), clients trompés sur la nature de l’erreur ; aucune fuite.',
  'Migration 20261007140000 : PT404 (→ 404) partout ; l’indice « introuvable » ne change pas.', 'Corrigée — en production (migration poussée le 05/10)',
  'API-005 : 404 + indice ; 110 tests pgTAP passent.', 'OWASP A10:2025', 'API-005')
a('ANO-006', 'Le compartiment public `fiches` se listait', 'Medium', 'API (Storage)',
  "Un visiteur listait les fichiers de chaque dossier : photos d'une fiche pas encore publiée, et identifiants des comptes (noms des dossiers).",
  'anon.storage.from("fiches").list(<identifiant>) (API-016).', "Politique de lecture `fiches_lecture_publique` ouverte à tous, alors que l'affichage passe par l'adresse publique.",
  'Fuite de photos non publiées et énumération des identifiants de compte.', 'Lecture des objets réservée au propriétaire du dossier ; les adresses publiques restent servies.',
  'Corrigée — en production (migration poussée le 05/10)', 'API-016 : 0 fichier ; pgTAP 10 ; pages publiques retestées (phase 3).', 'OWASP A01:2025', 'API-016')
a('ANO-007', 'Signalements en double sous concurrence', 'Low', 'API',
  "signaler() réutilisait le signalement ouvert, mais 10 appels simultanés en ont créé 9.",
  '10 rpc signaler en parallèle (API-018).', 'Contrôle puis insertion sans contrainte d’unicité (course).',
  'File de modération polluée ; contourne en partie la limite de 20 par jour.', 'Index unique partiel + reprise du signalement existant en cas de conflit.',
  'Corrigée — en production (migration poussée le 05/10)', 'API-018 : 1 signalement ; pgTAP 10.', 'OWASP A10:2025', 'API-018')
a('ANO-008', 'Droits des visiteurs sur les tables privées et description de l’API', 'Low', 'API',
  "Les visiteurs avaient les droits SQL sur 11 tables privées (la RLS ne leur rendait aucune ligne) ; la description publique de l'API les détaillait.",
  'GET /rest/v1/ sans session (API-010).', 'Droits par défaut de Supabase conservés.',
  'Aucune donnée lisible ; carte du schéma offerte, et une politique future trop large exposerait les données.',
  'Retirer tous les droits des visiteurs sur ces tables.', 'Corrigée — en production (migration poussée le 05/10)',
  'Description passée de 134 à 76 Ko ; pgTAP 02 et 10 ; pages publiques retestées.', 'OWASP A02:2025', 'API-010')
a('ANO-009', 'Aucune limite de débit sur les messages', 'Low', 'API',
  "Un compte peut envoyer des dizaines de messages par seconde (60 en 147 ms), chacun déclenchant une notification.",
  '60 POST simultanés (API-017).', 'Pas de limite par auteur côté base ; Supabase ne limite pas l’API REST.',
  'Harcèlement par rafale de messages et de notifications ; atténué par le blocage, la limite de 3 demandes en attente et de conversations ouvertes par jour.',
  'Limiter par auteur (ex. 30 messages par minute) dans un déclencheur, indice « trop_vite ».', 'Corrigée (07/10) — déclencheur messages_debit, 30 messages par minute (paramètre messagerie.messages_par_minute), hint « trop_vite » traduit sur le site et dans l’appli (build 17)', 'Retest local : 6e message refusé avec une limite à 5 ; l’autre partie écrit normalement ; messages écrits par le serveur non comptés (supabase/tests/21)', 'API4:2023', 'API-017')

a('ANO-010', 'Pas de double authentification pour l’équipe', 'High', 'Web (administration)',
  "Les comptes de l'équipe (dont le Super Admin) se connectent avec un mot de passe seul ; l'administration donne accès aux pièces d'identité, aux comptes et aux décisions.",
  'listFactors du Super Admin : 0 facteur, niveau aal1 ; admin_utilisateurs accepté (SES-013).', 'Fonction non mise en place.',
  "Un mot de passe d'équipe volé ou deviné suffit pour consulter les pièces d'identité et agir sur les comptes.",
  "Activer le second facteur TOTP de Supabase pour l'équipe et l'exiger (aal2) dans a_la_permission et sur /admin ; écran d'inscription du facteur.",
  'Corrigée (07/10) — mise en ligne : TOTP actif dans Supabase, migration 20261009120000, fonction admin-actions, site ; appli : build 17',
  'Retest local : sans session aal2, admin_* et admin-actions refusés, admin_moi « a_configurer » / « a_verifier » ; inscription par QR code et code vérifiés dans le navigateur ; retrait du facteur par un Super Admin, journalisé (supabase/tests/19, scripts/test-admin.mjs, e2e)',
  'ASVS V6.3 (niveau 2), OWASP A07:2025', 'SES-013')
a('ANO-011', 'Jeton d’accès encore valable après déconnexion, révocation ou blocage', 'High', 'API',
  "Les jetons d'accès de Supabase valent une heure : après une déconnexion, une révocation par l'équipe, un changement de mot de passe ou le blocage du compte, un jeton volé gardait tout l'accès à l'API, administration comprise.",
  'Se déconnecter puis appeler l’API avec l’ancien jeton : 200 (SES-004, SES-007, SES-014).', 'Jetons autoportés, sans vérification de la session côté base.',
  "Critère bloquant de la mission (« jeton réutilisable après révocation ») ; l'équipe ne pouvait pas couper une session compromise.",
  "Migration 20261007160000 : `verifier_session` exécutée par PostgREST avant chaque requête (session existante, compte non bloqué), politiques restrictives sur le stockage et les tables du temps réel, `a_la_permission` exigeant la session.",
  'Corrigée — en production (migration poussée le 05/10)', 'SES-004, SES-007, SES-014 : 401 ; pgTAP 11 ; 30 tests historiques et phases 3 à 6 sans régression.',
  'ASVS V7.4, OWASP A07:2025', 'SES-004, SES-007, SES-014')
a('ANO-012', 'Réutilisation d’un jeton de renouvellement : la lignée n’est pas révoquée', 'Informational', 'API (GoTrue)',
  "Rejouer un ancien jeton de renouvellement est refusé, mais ne révoque pas la session légitime ; juste après une rotation, le parent rend la session active (choix de GoTrue).",
  'SES-005.', 'Comportement de GoTrue.', 'Une tentative de vol détectée ne coupe pas la session ; fenêtre courte.',
  'Rien à changer côté application ; à suivre dans les versions de Supabase Auth.', 'Constat', '', 'RFC 9700 §4.14', 'SES-005')
a('ANO-013', 'Force brute et bourrage d’identifiants : protections à vérifier en production', 'Medium', 'API (GoTrue)',
  "En local, aucune limite sur 35 mauvais mots de passe ; en production, seule la limite par adresse IP de Supabase s'applique. Pas de captcha (SCRUM-89), pas de verrouillage du compte.",
  'SES-099.', 'Pas de captcha ; limite par IP seulement.', "Attaque distribuée sur les mots de passe ; création de comptes en masse.",
  "Limites vues le 05/10 : valeurs par défaut, à garder (sur les réseaux mobiles, de nombreux abonnés partagent souvent une même adresse IP). CAPTCHA (hCaptcha ou Turnstile) : d'abord l'envoyer depuis le site et l'appli à l'inscription, la connexion et la réinitialisation (SCRUM-89), puis l'activer. Activé avant, il refuserait toutes les connexions.",
  'Corrigée — CAPTCHA en ligne (site, builds 14 et suivantes) et exigé par Supabase depuis le 06/10 ; limites de débit par défaut gardées', 'SES-099 : réglage vu dans le tableau de bord (capture du 05/10). CAPTCHA : CAPTCHA-001 à 004 (le jeton accompagne chaque formulaire) ; avec le CAPTCHA exigé par la base locale, acceptation et refus vérifiés sur le site et dans l’appli Android, widget et jeton vérifiés sur iOS (clé imposant la case à cocher).', 'ASVS V6.3, OWASP A07:2025', 'SES-099')

a('ANO-014', 'Pas de supervision des erreurs ni d’alertes de sécurité', 'Medium', 'Exploitation',
  "Aucune collecte des erreurs du site ni de l'appli (pas de Sentry ou équivalent), aucune alerte sur les échecs de connexion, les actions de l'équipe ou les pannes.",
  'Revue de la configuration et du code (SEC-013).', 'Non mis en place.',
  "Une panne, une régression ou une attaque en production passerait inaperçue jusqu'au signalement d'un utilisateur.",
  "Sentry (ou équivalent) pour le site et l'appli ; alertes Supabase (journaux d'authentification, erreurs) ; revue hebdomadaire du journal de l'équipe.",
  'Corrigée (07/10) — supervision dans la base, sans nouveau sous-traitant ; mise en ligne : migration 20261009130000, site ; appli : build 17',
  'Retest local : erreur du navigateur remontée, e-mail masqué, visible dans Administration → Supervision ; alertes (pic, erreur nouvelle, refus en série, équipe, authentification) une fois par 6 h (supabase/tests/20). Envoi des e-mails : clé Resend de la production',
  'OWASP A09:2025', 'SEC-013')
a('ANO-015', 'Dépendances des outils de build Expo : uuid (modéré), node-forge (haut)', 'Informational', 'Outillage',
  "uuid < 11.1.1 (contrôle de taille manquant quand un tampon est fourni), tiré par xcode@3.0.1 d'Expo ; node-forge ≤ 1.4.0 (vérification de signature RSA trop permissive), tiré par @expo/cli. Aucune version corrigée de node-forge publiée au 02/10/2026.",
  'pnpm audit --prod (SEC-008, CODE-004).', 'Dépendances transitives des outils Expo (compilation, serveur de développement).',
  "Aucun pour les utilisateurs : outils de compilation, absents du paquet de l'appli et du site.",
  'Suivre les mises à jour d’Expo ; relancer pnpm audit avant chaque build.', 'Constat', '', 'OWASP A03:2025', 'SEC-008, CODE-004')

a('ANO-016', 'Double réservation par requêtes simultanées', 'High', 'API',
  "Le contrôle du créneau lisait les réservations confirmées puis confirmait, sans verrou : 5 confirmations simultanées sur une journée de capacité 1 en ont confirmé 4. Même chemin pour la réservation directe.",
  'FRAUD-001 : 5 PATCH confirmee en parallèle.', 'Lecture puis écriture sans verrou (lecture validée, READ COMMITTED).',
  "Critère bloquant : plusieurs clients confirmés pour le même créneau ; plus probable avec la réservation directe sur un créneau prisé.",
  'Verrou de transaction par prestataire (pg_advisory_xact_lock) avant le contrôle du créneau.', 'Corrigée — en production (migration poussée le 05/10)',
  'FRAUD-001 : 1 confirmée sur 5 ; FRAUD-008 (réservation directe) : 1 sur 5 ; pgTAP 12.', 'Go/No-Go, OWASP A10:2025', 'FRAUD-001, FRAUD-008')
a('ANO-017', 'Limite de demandes en attente contournée par concurrence', 'Medium', 'API',
  "10 demandes simultanées d'un client chez un prestataire en ont créé 6 pour une limite de 3.", 'FRAUD-002.', 'Comptage puis insertion sans verrou.',
  'Inondation de demandes chez un prestataire.', 'Même verrou par prestataire avant de compter.', 'Corrigée — en production (migration poussée le 05/10)',
  'FRAUD-002 : 3 sur 10.', 'OWASP A10:2025', 'FRAUD-002')
a('ANO-018', 'Un prestataire pouvait réserver sa propre fiche (et s’attribuer un avis)', 'Medium', 'API',
  "Rien n'interdisait à un prestataire de réserver sa fiche ; la prestation close, il pouvait laisser un avis sur lui-même.",
  'FRAUD-006 : 201.', 'Pas de contrôle client ≠ propriétaire de la fiche.', 'Notes gonflées, avis frauduleux.',
  'Refus à la création (déclencheur reservations_pas_sa_fiche) et dans avis_guard ; message clair sur le site et l’appli.',
  'Corrigée — en production (migration poussée le 05/10)', 'FRAUD-006 : 400 ; pgTAP 12.', 'Fraude métier', 'FRAUD-006')
a('ANO-019', 'Pièce déposée sans message : impossible à retirer', 'Low', 'API',
  "Le site et l'appli déposent la pièce puis publient le message (ou la réponse au litige) ; si la publication échoue — contrepartie qui a bloqué l'auteur, réseau, litige clos — ils retirent la pièce. Aucune règle ne permettait ce retrait : il échouait sans erreur.",
  'UPL-009 : dépôt dans la conversation, puis DELETE par son auteur : la pièce reste.', 'Pas de règle de suppression sur les stockages messages et litiges ; litiges : aucun ménage côté client.',
  "Pièce restée lisible dans le dossier de la conversation par l'autre partie, y compris celle qui avait bloqué l'auteur ; stockage consommé.",
  "Règles « retrait d'une pièce non publiée par son auteur » (messages, litiges) ; ménage ajouté au site et à l'appli pour les litiges.",
  'Corrigée — règles et site en production (05/10) ; appli : build 13', 'UPL-009 : retirée ; pièce publiée toujours intouchable ; pgTAP 13.', 'Mission §13', 'UPL-009')
a('ANO-020', 'Aucun plafond de dépôt par compte', 'Medium', 'API',
  "Un compte pouvait déposer sans limite (25 Mo par fichier dans la messagerie). Quarante dépôts remplissent l'offre gratuite de Supabase (1 Go) et bloquent les dépôts de tout le monde ; sur l'offre payante, la facture monte.",
  'UPL-010 : dépôts en rafale, aucun refus.', 'Plafonds par fichier seulement, rien par compte (OWASP API4:2023, consommation de ressources).',
  'Indisponibilité des dépôts pour tous, ou coût de stockage.', 'Règle restrictive sur tout dépôt : 300 fichiers et 750 Mo par compte sur 24 h glissantes.',
  'Corrigée — en production (migration poussée le 05/10)', 'UPL-010 : 300 acceptés puis refus ; contrôle en 0,2 ms ; pgTAP 13.', 'OWASP API4:2023', 'UPL-010')
a('ANO-021', 'Contenu des fichiers non vérifié par le serveur', 'Informational', 'API',
  "Le stockage se fie au type annoncé : du HTML ou du SVG annoncé image/png est accepté, un fichier vide aussi. Le site et l'appli réencodent pourtant toute photo en JPEG et lisent l'en-tête des PDF : seul un client modifié peut le faire.",
  'UPL-004, UPL-005.', 'Fonctionnement de Supabase Storage (pas d’analyse du contenu).',
  "Faible : le fichier est servi avec le type annoncé, aucun script ne s'exécute (Chromium) ; il reste visible du seul dossier concerné.",
  "Accepté en l'état. À terme : servir les photos publiques réencodées (transformation d'images Supabase), et en-tête nosniff — absent du stockage de Supabase, en production comme en local.",
  'Acceptée (17/10) — dépend de l’offre Pro de Supabase (transformation d’images)', 'Production (passif) : photo publique servie en image/jpeg, sans nosniff. 17/10 : le stockage de Supabase n’analyse pas le contenu et n’envoie pas nosniff ; la seule parade côté serveur (servir des photos réencodées) exige l’offre Pro, attendue pour les sauvegardes (OPS-01).', 'Mission §13', 'UPL-004, UPL-005')
a('ANO-022', 'Nom de fichier très long : erreur 500 du stockage', 'Low', 'API',
  "Un nom de 1 100 caractères faisait échouer le stockage lui-même (500) au lieu d'un refus.", 'UPL-006.', 'Limite du service de stockage, atteinte avant tout contrôle.',
  'Aucune donnée touchée ; erreur serveur exploitable seulement pour du bruit.', 'Noms limités à 300 caractères dans la règle restrictive de dépôt (les clients en produisent moins de 80).',
  'Corrigée — en production (migration poussée le 05/10)', 'UPL-006 : 400.', 'Mission §26', 'UPL-006')
a('ANO-023', 'Mot de passe, jetons et données personnelles en clair dans le cache HTTP de l’appli', 'High', 'iOS, Android',
  "React Native passe par le cache d'URL partagé d'iOS, qui gardait sur le disque (Library/Caches/sn.presta.app/Cache.db) la requête de connexion — e-mail et mot de passe en clair — et sa réponse (access et refresh tokens), puis les réponses de l'API : profil, réservations, conversations, notifications. Le trousseau ne protégeait donc plus rien.",
  'IOS-008 : connexion sur le simulateur, puis lecture de Cache.db (sqlite3) : entrée POST /auth/v1/token avec le corps de la requête.',
  "Cache d'URL par défaut de React Native (NSURLSession) ; ni l'authentification ni l'API REST n'envoient Cache-Control: no-store. Android : React Native donne aussi un cache de 10 Mo à OkHttp (lectures).",
  "Quiconque lit les fichiers de l'appli (appareil saisi ou débridé, outil d'extraction) obtient le mot de passe et une session valide ; les données restent après la déconnexion.",
  "Module natif sans-cache-http : au lancement, cache d'URL de capacité nulle et purge de celui des versions précédentes (iOS) ; client OkHttp sans cache et purge de cache/http-cache (Android). En plus, toute réponse de l'API REST porte Cache-Control: no-store (aussi pour les navigateurs du site).",
  'Corrigée — en-tête en production (05/10) ; appli : build 13', "IOS-008 : cache purgé à la mise à jour ; plus rien d'écrit ; en-tête vérifié (GET et RPC) ; pgTAP 11. AND-007 : pas de cache/http-cache sur Android.",
  'MASVS-STORAGE-2, MASTG-TEST-0052, OWASP M9:2024', 'IOS-008, AND-007')
a('ANO-024', 'La session survivait à la désinstallation de l’appli (iOS)', 'Low', 'iOS',
  "Le trousseau d'iOS n'est pas effacé quand on supprime l'appli : réinstallée, elle rouvrait la session de la personne précédente.",
  'IOS-012 : désinstaller, réinstaller, lancer : connecté.', 'Session gardée dans le trousseau, sans marque d’installation.',
  "Une personne qui supprime l'appli pour se déconnecter ne l'est pas ; le suivant qui l'installe sur le téléphone retrouve son compte.",
  "Marque d'installation dans AsyncStorage (effacé avec l'appli) : sans elle, la session héritée est effacée avant toute lecture. Les testeurs actuels devront se reconnecter une fois.",
  'Corrigée — build 13', 'IOS-012 : trousseau purgé, appli déconnectée ; redémarrage simple : session gardée.', 'MASVS-STORAGE', 'IOS-012')
a('ANO-025', 'Manifeste de confidentialité : données collectées non déclarées', 'Informational', 'iOS',
  "PrivacyInfo.xcprivacy déclare les API à raison obligatoire, mais une liste vide de données collectées.", 'IOS-006.', 'Manifeste généré par Expo, non complété.',
  "Rapport de confidentialité d'Xcode incomplet ; aucune incidence sur l'étiquette App Store, déclarée à part.",
  "Déclarer e-mail, nom, téléphone, photos, contenus, identifiant (liés à l'utilisateur, non utilisés pour le suivi), en cohérence avec l'étiquette App Store.",
  'Corrigée — build 26', 'app.json (ios.privacyManifests) : 12 types de données, liés à la personne, sans suivi, finalité « fonctionnement de l’app », comme l’étiquette de la fiche App Store (docs/app-store/fiche-app-store.md).', 'Exigence Apple', 'IOS-006')
a('ANO-026', 'Capture du sélecteur d’applis : la dernière page est enregistrée', 'Informational', 'iOS, Android',
  "En passant en arrière-plan, iOS enregistre une image de l'écran (par exemple une conversation) dans le conteneur de l'appli, affichée dans le sélecteur d'applis.",
  'IOS-014.', 'Comportement standard d’iOS.', "Visible par qui tient le téléphone déverrouillé ; lisible sur un appareil extrait.",
  "Facultatif : masquer le contenu (voile ou écran neutre) au passage en arrière-plan, au moins sur la messagerie et les pièces.",
  'Corrigée — build 26', '17/10, simulateur iOS : le voile JavaScript (CacheApercu, depuis le 26/09) arrivait après la photo d’iOS ; un voile natif posé à la désactivation de la scène (module sans-cache-http) donne une capture SplashBoard crème, sans contenu. Android 13+ : setRecentsScreenshotEnabled(false), compilé, non essayé sur appareil.', 'MASTG-TEST-0059, MASTG-TEST-0010', 'IOS-014, AND-012')
a('ANO-027', 'Photos privées et pièces d’identité restaient dans le cache d’images après déconnexion (Android)', 'Low', 'Android',
  "React Native affiche les images avec Fresco, qui les garde sur le disque (cache/image_cache) : photos des conversations, pièces de litige, pièces d'identité du dossier de vérification. Elles y restaient après la déconnexion.",
  'AND-007 : photo privée retrouvée octet pour octet dans le cache après déconnexion.', 'Cache disque de Fresco jamais vidé.',
  "Sur un téléphone partagé ou extrait, images privées lisibles après le départ de la personne.",
  "Fonction native viderCacheImages() (module sans-cache-http), appelée à la déconnexion et à la suppression du compte.",
  'Corrigée — build 13', 'AND-007 : 0 fichier dans le cache après déconnexion.', 'MASVS-STORAGE-2', 'AND-007')
a('ANO-028', 'Permissions Android superflues', 'Low', 'Android',
  "Le manifeste déclarait la superposition à d'autres applis (SYSTEM_ALERT_WINDOW), le micro et la biométrie, que l'appli n'utilise pas : la fiche Play Store les affiche.",
  'AND-001.', 'Valeurs par défaut du gabarit Expo et des modules (sélecteur de photos, SecureStore).', 'Méfiance des utilisateurs, surface inutile.',
  'android.blockedPermissions dans app.json. Le micro reste déclaré sur iOS : sans cette phrase, Apple refuse un binaire contenant du code de capture vidéo (jamais demandé à l’usage).',
  'Corrigée — build 13', 'AND-001 : absentes de l’APK.', 'MASVS-PLATFORM-1', 'AND-001')
a('ANO-029', 'Sauvegarde automatique Android sans règles', 'Low', 'Android',
  "allowBackup=true sans règles d'exclusion : Google Drive et le transfert d'appareil emportaient les données de l'appli (préférences, AsyncStorage, texte chiffré de la session, inutilisable ailleurs).",
  'AND-002.', 'Valeur par défaut d’Expo.', 'Restauration d’une session chiffrée illisible sur un autre appareil ; données recopiées sans besoin.',
  'allowBackup=false (rien à sauvegarder : la session se rouvre en se connectant).', 'Corrigée — build 13', 'AND-002 : « Backup is not allowed ».', 'MASVS-STORAGE-2', 'AND-002')
a('ANO-030', 'Android : croix de fermeture de la connexion sous la barre d’état', 'Low', 'Android',
  "Présentée en modale plein écran (bord à bord imposé depuis Android 15), la connexion n'appliquait pas la marge de la barre d'état : la croix se trouvait sous l'heure et la batterie.",
  'AND-011.', 'Marge haute absente (sur iOS, la feuille modale la donne).', 'Fermeture difficile.', "Marge de la barre d'état ajoutée sur Android.",
  'Corrigée — build 13', 'AND-011 : croix visible, fermeture fonctionnelle.', 'Mission §24', 'AND-011')
a('ANO-031', 'Notifications : envoi à Expo sans jeton d’accès', 'Low', 'Serveur',
  "Le service de notifications d'Expo accepte un envoi de quiconque connaît le jeton d'un téléphone : un tiers qui en obtiendrait un pourrait écrire au nom de Presta Konnect.",
  'NOTIF-005 (revue).', "« Enhanced Security for Push Notifications » non activé ; la fonction d'envoi n'envoie pas de jeton.",
  'Hameçonnage ciblé, à condition de connaître un jeton (protégé par les règles d’accès).',
  "envoyer_expo envoie le jeton d'accès s'il est rangé dans Vault (« expo_access_token »). À faire : créer le jeton sur expo.dev, le ranger dans Vault, puis activer le réglage du projet.",
  'Code prêt — en production (05/10) ; jeton Expo à créer puis activer', 'pgTAP 14 : en-tête présent seulement avec le jeton.', 'Mission §20', 'NOTIF-005')
a('ANO-032', 'Extrait des messages sur l’écran verrouillé (Android)', 'Low', 'Android, serveur',
  "Une notification de message montre l'expéditeur et les 140 premiers caractères. Android l'affichait en entier sur l'écran verrouillé ; le texte transite par Expo, Apple et Google.",
  'NOTIF-001.', 'Canal de notifications créé sans visibilité restreinte.', "Lecture d'un message privé par quiconque voit le téléphone.",
  "Canal Android en visibilité « privée » : contenu masqué sur écran verrouillé sécurisé (nouvelles installations). iOS le fait déjà par défaut (aperçus « si déverrouillé »). À déclarer : Expo, Apple, Google comme sous-traitants (phase 15).",
  'Corrigée — build 13 (Android)', '', 'RGPD art. 25, Mission §20', 'NOTIF-001')
a('ANO-033', 'Déconnexion hors ligne : le téléphone reste inscrit aux notifications', 'Low', 'iOS, Android',
  "La déconnexion retire le jeton de notification avant de fermer la session ; sans réseau, ce retrait échoue et le téléphone continue de recevoir les notifications du compte.",
  'NOTIF-003 (revue).', 'Retrait possible seulement avec la session ouverte.', 'Notifications du compte visibles par la personne suivante sur le téléphone.',
  "Recommandé : retenir le jeton à libérer et le retirer à la reconnexion au réseau (fonction serveur dédiée), ou lier le jeton à la session et ne plus envoyer quand elle est fermée.",
  'Corrigée (07/10) — appareils liés à leur session (appareils.session_id, posé par le serveur) : une session fermée ne reçoit plus rien ; l’appli finit la déconnexion au retour du réseau (build 17)', 'Retest local : session ouverte, l’appareil reçoit ; session supprimée, plus rien ; session imposée par le client ignorée (supabase/tests/21). Fin de déconnexion hors ligne : vérification sur téléphone avec la build 17', 'Mission §20', 'NOTIF-003')
a('ANO-034', 'Pages connectées du site : le pied de page sautait au chargement', 'Low', 'Web',
  "Pendant le chargement côté client, le contenu est court : le pied de page s'affichait en haut, puis était repoussé par la liste chargée. CLS 0,11 à 0,22 (seuil Google : 0,1).",
  'PERF-002 ; diagnostic : décalage du footer.pied.', 'Contenu sans hauteur minimale.', 'Mauvais score Web Vitals, clics manqués.',
  "Contenu du site à hauteur d'écran au minimum : le pied de page commence sous la ligne de flottaison.", 'Corrigée — site en ligne (05/10)', 'PERF-002 : CLS 0 sur les quatre pages.', 'Web Vitals', 'PERF-002')
a('ANO-035', 'Photos des fiches : originaux en vignettes, sans cache', 'Medium', 'Web, mobile',
  "Les listes téléchargent les photos d'origine (jusqu'à 2 000 px, ~250 Ko) pour des vignettes de 331×145 ; en production elles sont servies avec cache-control: no-cache, donc revalidées et non gardées par le CDN.",
  'PERF-001, PERF-005 ; en-têtes vérifiés en production (lecture publique).', 'Pas de vignette ; photos envoyées sans durée de cache longue.',
  "Données mobiles et temps d'affichage (LCP 2,5 s en 4G lente sur /recherche), coût de bande passante.",
  "Fait : nouvelles photos de fiche envoyées avec une durée de cache d'un an (noms uniques). À faire : vignettes (transformation d'images de Supabase, offre Pro, ou vignette créée à l'envoi) ; remettre la durée de cache des photos existantes.",
  'Corrigée (07/10) — vignettes de 640 px créées à l’envoi (site ; appli : build 17), cartes avec repli sur l’original ; photos existantes : scripts/vignettes-existantes.mjs --ecrire --cache',
  'Retest local : 14 photos, vignettes de 4 à 8 Ko au lieu de 12 à 67 Ko, cache d’un an ; cartes de /recherche servies en vignettes, repli sur l’original vérifié',
  'Mission §23', 'PERF-001, PERF-005')
a('ANO-036', 'Contrastes insuffisants et liens repérables par la seule couleur', 'Medium', 'Web, iOS, Android',
  "Le gris des textes tertiaires (#8C8778) atteignait 4,48:1 sur les cartes du site (4,5:1 requis) et 3,52:1 sur les surfaces les plus claires de l'appli ; les liens dans le texte ne se distinguaient du texte que par leur couleur (1,16:1, 3:1 requis, sans soulignement).",
  'A11Y-001, A11Y-002, A11Y-010 (axe-core, calcul des jetons).', 'Jetons de couleur choisis à l’œil ; liens sans soulignement.',
  'Lecture difficile pour les malvoyants et en plein soleil ; liens invisibles pour les daltoniens.',
  'Site : --creme-3 = #9A9586 (≥ 4,66:1 sur toutes les surfaces), liens soulignés. Appli : texteTertiaire = #A09B8C (≥ 4,55:1).',
  'Corrigée — site en ligne (05/10) ; appli : build 13', 'A11Y-001, A11Y-002 : 0 violation ; A11Y-010 : ≥ 4,55:1.', 'WCAG 1.4.1, 1.4.3', 'A11Y-001, A11Y-002, A11Y-010')
a('ANO-037', 'Attributs ARIA invalides', 'Low', 'Web',
  "Les choix « Je réserve / Je suis prestataire » (role=radio) portaient aussi aria-pressed ; la recherche de l'administration portait aria-expanded (interdit sur un champ de recherche) et un aria-controls vers une zone absente.",
  'A11Y-001, A11Y-002.', 'Attributs ajoutés sans vérifier le rôle.', 'Annonces incohérentes des lecteurs d’écran.',
  'aria-pressed retiré, groupe nommé « Type de compte » ; aria-expanded retiré, aria-controls posé seulement quand les résultats existent.', 'Corrigée — site en ligne (05/10)', 'A11Y-001, A11Y-002 : 0 violation.', 'WCAG 4.1.2', 'A11Y-001, A11Y-002')
a('ANO-038', 'Erreurs de formulaire non annoncées aux lecteurs d’écran', 'Medium', 'Web',
  "Les messages d'erreur s'affichaient sous les champs sans leur être reliés ni être annoncés : 23 des 38 messages d'erreur du site n'avaient pas role=\"alert\" ; la connexion et l'inscription n'indiquaient pas les champs en erreur.",
  'A11Y-006 : connexion envoyée vide, aucun aria-invalid ni zone d’alerte.', 'Messages ajoutés visuellement seulement.',
  "Une personne aveugle ne sait pas pourquoi son envoi échoue.",
  'Connexion et inscription : aria-invalid et aria-describedby sur les champs, role="alert" sur les messages ; role="alert" sur tous les autres messages d’erreur du site.',
  'Corrigée — site en ligne (05/10)', 'A11Y-006 : 2 champs signalés, 2 messages annoncés.', 'WCAG 3.3.1, 4.1.3', 'A11Y-006')
a('ANO-039', 'Cookies : deux non annoncés, durée de session supérieure à l’annonce', 'Low', 'Web',
  "Le site posait presta-activite et presta-ouverture (limites de session) que la politique ne mentionnait pas, et un cookie de session de 400 jours pour « un an au plus » annoncé.",
  'RGPD-001.', '@supabase/ssr impose 400 jours ; cookies de limites ajoutés après la rédaction de la politique.', 'Information incomplète des personnes.',
  'Politique (§11) complétée ; durée des cookies de session ramenée à un an à l’écriture (bornerDuree).', 'Corrigée — site en ligne (05/10)', 'RGPD-001 : 365 j, cookies tous annoncés.', 'Loi 2008-12, Politique §11', 'RGPD-001')
a('ANO-040', 'Export des données incomplet', 'Low', 'Serveur',
  "L'export préparé par l'équipe pour une demande d'accès omettait les avis reçus, litiges, devis, signalements, blocages, le dossier de vérification et la liste des fichiers.",
  'RGPD-005.', 'Fonction écrite pour les données principales.', "Réponse incomplète à une demande d'accès.",
  "Rubriques ajoutées, en s'en tenant à la personne : avis reçus sans leur auteur, ses seuls messages de litige (jamais les notes internes), liste des fichiers. Périmètre à valider.",
  'Corrigée — en production (migration poussée le 05/10)', 'RGPD-005 : 18 rubriques, aucune absente.', 'Loi 2008-12 art. 62', 'RGPD-005')
a('ANO-041', 'Durées de conservation annoncées mais non appliquées', 'Medium', 'Serveur',
  "La politique annonce des durées (pièces d'identité supprimées 6 mois après la décision, notifications 12 mois, conversations 3 ans…) ; aucune tâche ne purge quoi que ce soit : tout est gardé sans limite.",
  'RGPD-007 : cron.job ne contient aucune purge.', 'Durées encore entre crochets, non validées ; purge non développée.',
  "Engagement public non tenu ; plus de données exposées en cas d'incident, dont des pièces d'identité.",
  "Faire valider les durées, puis une purge planifiée par une fonction serveur (le stockage interdit d'effacer les fichiers en SQL) : pièces de vérification d'abord.",
  'Partiellement corrigée (17/10)', 'Migration 20261017120000 : tâche quotidienne « conservation » (notifications, signalements traités, litiges clos et leurs pièces, demandes sur les données traitées), durées réglables dans l’administration ; pgTAP 28. Les pièces d’identité sont effacées depuis le 13/10 (validation, 30 jours). Restent les réservations (un avis publié leur est lié) et le journal de l’équipe (inaltérable) : premières échéances en 2029, décision à prendre avant.', 'Loi 2008-12 art. 35', 'RGPD-007')
a('ANO-042', 'Adresse e-mail non modifiable par la personne', 'Low', 'Web, mobile',
  "Nom, téléphone, fiche et mot de passe se modifient seuls ; l'adresse e-mail non : il faut écrire à l'équipe.", 'RGPD-008.', 'Fonction non développée.',
  'Rectification plus lente ; charge pour l’équipe.', 'Changement d’adresse avec confirmation sur l’ancienne et la nouvelle (Supabase le permet).', 'Corrigée (07/10) — Mon compte (site) et Réglages → Adresse e-mail (appli, build 17), mot de passe actuel exigé ; modèle bilingue « Change Email Address » à coller dans Supabase', 'Retest local (e2e/adresse.spec.ts) : mauvais mot de passe refusé, puis adresse changée par les liens reçus. Constat : Supabase Auth v2.197 en local valide dès le premier lien malgré « Secure email change », d’où le mot de passe exigé', 'Loi 2008-12 art. 68', 'RGPD-008')
a('ANO-043', 'Aucune barrière avant mise en production', 'Medium', 'CI/CD',
  "Le site se déployait et les applis se compilaient sans aucun contrôle : ni tests, ni vérification que les migrations étaient en production. Un site appelant des fonctions absentes de la base pouvait partir — c'est l'état actuel : 9 migrations locales manquent en production.",
  'CICD-001 : lecture des scripts ; scripts/controles.sh bloque sur les 9 migrations.', 'Pas d’intégration continue ; scripts de déploiement sans étape de contrôle.',
  'Production cassée ou régression livrée sans le savoir.',
  "scripts/controles.sh, appelé par deployer-site.sh, build-ios.sh et build-android.sh : migrations en production, traductions, types, tests de la base. Intégration continue proposée (docs/audit/2026-10-01/ci-propose.yml), à activer.",
  'Corrigée (barrière locale) ; CI à activer', 'CICD-001.', 'Mission §29', 'CICD-001')
a('ANO-044', 'Pas de lint ni de tests unitaires JS', 'Low', 'Code',
  "Aucune configuration ESLint ; aucun test unitaire des schémas, utilitaires et règles côté client. Les tests reposent sur la base (pgTAP) et le bout en bout.",
  'CODE-002, CODE-003.', 'Outillage non mis en place.', 'Défauts simples détectés tard.',
  'ESLint (règles React, hooks, accessibilité) ; Vitest pour les schémas et utilitaires partagés.', 'Corrigée (08/10) — oxlint (TypeScript, hooks, accessibilité, Next ; 0 erreur, 17 avertissements) et Vitest (14 tests des schémas et utilitaires), dans scripts/controles.sh avant chaque mise en production', 'Corrections apportées : 2 liens internes, 2 appels fetch, 3 scripts ; exceptions justifiées en commentaire', 'Mission §28', 'CODE-002, CODE-003')
a('ANO-045', 'Ni préproduction ni procédure de retour arrière de la base', 'Low', 'CI/CD',
  "Les changements passent de la base locale à la production ; les migrations sont à sens unique, sans sauvegarde systématique avant de les pousser.",
  'CICD-003.', 'Environnement unique de production.', 'Retour arrière lent en cas de migration fautive.',
  "Projet ou branche Supabase de préproduction ; sauvegarde (pg_dump) avant chaque supabase db push ; procédure écrite de retour arrière (Vercel, base, applis).",
  'Corrigée en partie (07/10) — sauvegarde de la production avant chaque push (scripts/pousser-migrations.sh), procédure écrite (docs/exploitation/retour-arriere.md) ; préproduction : décision de l’entreprise', 'Dump vérifié sur la base locale', 'Mission §29', 'CICD-003')
a('ANO-046', 'Notifications lues affichées trop pâles', 'Medium', 'Web',
  "Les notifications déjà lues étaient rendues à 70 % d'opacité : leur date tombait à 3,27:1 (#706d6d sur #131945), sous le seuil de 4,5:1. Révélé par la campagne complète, où le compte de test a des notifications lues.",
  'REG-003 puis A11Y-002 : axe-core sur /notifications avec des notifications lues.', 'Transparence appliquée à toute la ligne pour distinguer lu et non lu.',
  'Texte difficile à lire pour les malvoyants.', "Plus de transparence : une pastille dorée signale les nouvelles notifications (l'annonce « Nouveau » pour les lecteurs d'écran existait déjà).",
  'Corrigée — site en ligne (05/10)', 'REG-003 : campagne complète au vert, A11Y-002 sans violation.', 'WCAG 1.4.3', 'A11Y-002, REG-003')
a('ANO-047', 'Barrière de mise en production inutilisable dans un terminal', 'Low', 'CI/CD',
  "scripts/controles.sh s'arrêtait dès sa première étape sur « SyntaxError: Unexpected end of JSON input » quand on le lançait depuis un terminal : ni déploiement du site ni build possibles par les scripts.",
  "Signalé à l'usage le 05/10 ; reproduit avec env -u AI_AGENT -u CLAUDECODE ./scripts/controles.sh.",
  "La CLI Supabase répond en JSON quand elle se croit pilotée par un agent (variables AI_AGENT, CLAUDECODE) et par un tableau sinon. Le script, écrit et testé sous agent, ne lisait que le JSON : défaut du correctif d'ANO-043.",
  "Barrière fermée par erreur : rien n'est parti sans contrôle, mais rien ne pouvait partir.",
  "Format demandé explicitement (--output-format json) ; message clair si la réponse reste illisible.",
  'Corrigée', 'CICD-001 rejoué hors agent : au vert (74 migrations en production) ; bloque sur une migration factice ; puis sous agent.', 'Mission §34', 'CICD-001')

def ecrire():
    with (ICI / 'matrice-tests.csv').open('w', newline='') as f:
        w = csv.DictWriter(f, fieldnames=COLONNES)
        w.writeheader()
        w.writerows(TESTS)
    lignes = ['# Anomalies — audit du 1er octobre 2026', '',
              'Classées par gravité. Chaque anomalie a été reproduite avant toute correction.', '']
    ordre = ['Critical', 'High', 'Medium', 'Low', 'Informational']
    for an in sorted(ANOMALIES, key=lambda x: (ordre.index(x['Sévérité']), x['ID'])):
        lignes += [f"## {an['ID']} — {an['Titre']}", '',
                   f"**Gravité** : {an['Sévérité']} · **Plateforme** : {an['Plateforme']} · **Statut** : {an['Statut']}", '']
        for cle in ['Constat', 'Reproduction', 'Cause', 'Impact', 'Correctif', 'Retest', 'Références', 'Tests']:
            if an[cle]:
                lignes.append(f'- **{cle}** : {an[cle]}')
        lignes.append('')
    (ICI / 'anomalies.md').write_text('\n'.join(lignes))
    from collections import Counter
    print(len(TESTS), 'tests :', dict(Counter(x['Statut'] for x in TESTS)), '·', len(ANOMALIES), 'anomalies :',
          dict(Counter(x['Sévérité'] for x in ANOMALIES)))


if __name__ == '__main__':
    ecrire()
