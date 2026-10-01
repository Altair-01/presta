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

# ─── iPad (validation demandée avant l'audit, rattachée à la phase 10) ────
EI = 'Simulateur iPad Air 11 pouces, iPadOS 27, build Release, base locale ; captures dans la conversation'
t('IOS-001', 'iOS (iPad)', 'Compatibilité', 'Appli iPhone sur iPad', "Bouton Retour sous les commandes de fenêtre d'iPadOS", 'Appli ouverte en fenêtre',
  'Ouvrir une catégorie, toucher Retour, balayer depuis le bord', 'Retour à l’écran précédent', 'Medium', 'App Review 2.1 / 4.0',
  'PASS', EI, 'ANO-001', 'Corrigé (module coin-fenetre), retesté : Retour fonctionne')
t('IOS-002', 'iOS (iPad)', 'Parcours', 'Visiteur sur iPad', 'Accueil, catégorie, recherche avec suggestions, résultats, demande', 'Aucune',
  'Parcours au doigt', 'Écrans complets, contrôle « type de séance » obligatoire', 'Low', 'App Review 2.1', 'PASS', EI)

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
  'Corrigée — migration 20261007130000 à pousser AVANT de déployer le site et l’appli',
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
  'Migration 20261007140000 : PT404 (→ 404) partout ; l’indice « introuvable » ne change pas.', 'Corrigée — migration à pousser',
  'API-005 : 404 + indice ; 110 tests pgTAP passent.', 'OWASP A10:2025', 'API-005')
a('ANO-006', 'Le compartiment public `fiches` se listait', 'Medium', 'API (Storage)',
  "Un visiteur listait les fichiers de chaque dossier : photos d'une fiche pas encore publiée, et identifiants des comptes (noms des dossiers).",
  'anon.storage.from("fiches").list(<identifiant>) (API-016).', "Politique de lecture `fiches_lecture_publique` ouverte à tous, alors que l'affichage passe par l'adresse publique.",
  'Fuite de photos non publiées et énumération des identifiants de compte.', 'Lecture des objets réservée au propriétaire du dossier ; les adresses publiques restent servies.',
  'Corrigée — migration 20261007150000 à pousser', 'API-016 : 0 fichier ; pgTAP 10 ; pages publiques retestées (phase 3).', 'OWASP A01:2025', 'API-016')
a('ANO-007', 'Signalements en double sous concurrence', 'Low', 'API',
  "signaler() réutilisait le signalement ouvert, mais 10 appels simultanés en ont créé 9.",
  '10 rpc signaler en parallèle (API-018).', 'Contrôle puis insertion sans contrainte d’unicité (course).',
  'File de modération polluée ; contourne en partie la limite de 20 par jour.', 'Index unique partiel + reprise du signalement existant en cas de conflit.',
  'Corrigée — migration 20261007150000 à pousser', 'API-018 : 1 signalement ; pgTAP 10.', 'OWASP A10:2025', 'API-018')
a('ANO-008', 'Droits des visiteurs sur les tables privées et description de l’API', 'Low', 'API',
  "Les visiteurs avaient les droits SQL sur 11 tables privées (la RLS ne leur rendait aucune ligne) ; la description publique de l'API les détaillait.",
  'GET /rest/v1/ sans session (API-010).', 'Droits par défaut de Supabase conservés.',
  'Aucune donnée lisible ; carte du schéma offerte, et une politique future trop large exposerait les données.',
  'Retirer tous les droits des visiteurs sur ces tables.', 'Corrigée — migration 20261007150000 à pousser',
  'Description passée de 134 à 76 Ko ; pgTAP 02 et 10 ; pages publiques retestées.', 'OWASP A02:2025', 'API-010')
a('ANO-009', 'Aucune limite de débit sur les messages', 'Low', 'API',
  "Un compte peut envoyer des dizaines de messages par seconde (60 en 147 ms), chacun déclenchant une notification.",
  '60 POST simultanés (API-017).', 'Pas de limite par auteur côté base ; Supabase ne limite pas l’API REST.',
  'Harcèlement par rafale de messages et de notifications ; atténué par le blocage, la limite de 3 demandes en attente et de conversations ouvertes par jour.',
  'Limiter par auteur (ex. 30 messages par minute) dans un déclencheur, indice « trop_vite ».', 'Ouverte (recommandation)', '', 'API4:2023', 'API-017')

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
