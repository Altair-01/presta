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
