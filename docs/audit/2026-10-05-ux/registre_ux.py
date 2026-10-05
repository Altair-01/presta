"""Audit UX/UI du 5 octobre 2026 : problèmes trouvés, corrections, tests, restes.

    python3 docs/audit/2026-10-05-ux/registre_ux.py   → ux.json et tableaux de rapport-ux.md
"""
import json
import re
from pathlib import Path

ICI = Path(__file__).resolve().parent
GRAVITES = ['Bloquant', 'Important', 'Moyen', 'Mineur']

# ID, gravité, page, plateforme, description, impact, cause, correction, test, résultat
PROBLEMES = [
    ('UX-01', 'Important', 'Connexion, inscription, nouveau mot de passe', 'Site, iOS, Android',
     "Retour des testeurs : impossible de relire le mot de passe saisi.",
     "Erreurs de saisie, connexions ratées, mots de passe mal choisis.",
     "Champs de mot de passe sans bouton d'affichage.",
     "Bouton Afficher / Masquer sur les six écrans qui demandent un mot de passe (connexion, inscription, nouveau mot de passe ; site et appli), dans les composants communs ChampMotDePasse et Champ : masqué par défaut, bouton qui ne soumet rien, valeur gardée, focus gardé dans le champ, cible de 44 px, libellé pour les lecteurs d'écran, autocomplete inchangé, œil d'Edge masqué.",
     "MDP-001 à 005, NAV-002 (Safari), simulateur iPhone, émulateur Android.", "Corrigé"),
    ('UX-02', 'Important', 'Accueil, Devenir prestataire, textes juridiques, fiche', 'Site',
     "Retour des testeurs : trop de texte sur le site.",
     "Lecture découragée, parcours ralentis, informations clés noyées.",
     "Blocs qui se répètent (promesses, démarche, deux publics), paragraphes d'exemples, détails en vrac.",
     "Divulgation progressive : une ligne par promesse et par étape, blocs redondants retirés, trois métiers par famille (deux colonnes sans liste sur téléphone), questions repliées sur « Devenir prestataire » avec l'action en tête, sommaire replié sur les textes juridiques, doublon « Nouveau sur Presta Konnect » remplacé par « Aucun avis ». Aucune information obligatoire retirée : le détail est dans l'aide et les textes.",
     "Balayage 20-ux-balayage (mots, hauteur en écrans).", "Corrigé : accueil −43 % de mots, « Devenir prestataire » −43 %"),
    ('UX-03', 'Important', 'Pages connectées (cadre commun et 10 pages)', 'Site',
     "Écran vide (ni titre ni message) pendant le chargement, et jusqu'à 8 s quand le réseau lâche.",
     "La personne croit la page cassée ou ses données perdues.",
     "Emplacement de chargement vide ; le client Supabase réessaie trois fois (1, 2, 4 s) avant de rendre l'erreur.",
     "Composant Chargement : indicateur visible, « La connexion est lente » après 5 s, puis l'erreur avec « Réessayer ».",
     "ETAT-002, ETAT-005.", "Corrigé"),
    ('UX-04', 'Important', 'Espace prestataire → Ma fiche', 'Site',
     "Lecture ratée : « Créer ma fiche » proposé à un prestataire qui en a déjà une.",
     "Le prestataire croit sa fiche disparue et en recrée une.",
     "Erreur de lecture confondue avec l'absence de fiche.",
     "Message « Impossible de charger ces informations » et « Réessayer » ; le formulaire n'apparaît qu'après une lecture réussie.",
     "ETAT-005.", "Corrigé"),
    ('UX-05', 'Important', 'Connexion, inscription, nouveau mot de passe', 'iOS',
     "Détecté en testant UX-01 : après « Masquer », la première lettre tapée effaçait tout le mot de passe.",
     "Saisie perdue, contraire à la règle « ne jamais perdre la valeur saisie ».",
     "Comportement d'iOS pour un champ qui redevient masqué ; React Native ne le corrige pas.",
     "Module natif local modules/mot-de-passe : au masquage pendant la saisie, le texte est réinséré comme tapé.",
     "Simulateur : « bonjour », afficher, masquer, « b » → « bonjourb ».", "Corrigé"),
    ('UX-06', 'Important', 'Administration : utilisateurs, fiche prestataire', 'Site (ordinateur portable)',
     "À 1280 px, la page débordait de 186 px (utilisateurs) et 50 px (fiche prestataire).",
     "Défilement horizontal de toute la page, en-tête et filtres décalés.",
     "Colonne de contenu sans borne : un tableau large l'élargissait.",
     "Colonne bornée (minmax(0, 1fr)) : le tableau défile dans son cadre.",
     "Balayage : 0 débordement sur 344 mesures.", "Corrigé"),
    ('UX-07', 'Moyen', 'Litige, avis à laisser', 'Site',
     "Lecture ratée : « Litige introuvable », « Réservation introuvable ».",
     "Inquiétude ; la personne croit la réservation supprimée.",
     "Panne réseau confondue avec l'absence de donnée.",
     "Règle commune estIntrouvable() : « introuvable » seulement si la donnée n'existe pas, sinon l'erreur avec « Réessayer ».",
     "ETAT-002.", "Corrigé"),
    ('UX-08', 'Moyen', 'Messages', 'Site',
     "Lecture ratée : seul le titre « Messages » s'affichait.",
     "La personne croit n'avoir aucune conversation.", "Échec ignoré.",
     "Chargement visible puis erreur avec « Réessayer ».", "ETAT-002.", "Corrigé"),
    ('UX-09', 'Moyen', 'Espace prestataire → nouvelle prestation', 'Site',
     "Sans fiche, le formulaire s'affichait et « Enregistrer » ne faisait rien.",
     "Saisie perdue, aucune explication.", "Absence de fiche non traitée à l'affichage.",
     "« Créez d'abord votre fiche » avec le lien, avant toute saisie.", "Revue de code, ETAT-005.", "Corrigé"),
    ('UX-10', 'Moyen', 'Toutes les pages', 'Site',
     "Connexion coupée : rien ne le signalait.", "Actions qui échouent sans raison apparente.",
     "Pas de suivi de l'état du réseau.", "Bandeau « Hors ligne : vérifiez votre connexion » tant que le réseau manque.",
     "ETAT-004, NAV-004 (Safari).", "Corrigé"),
    ('UX-11', 'Moyen', 'Pied de page, fil d\'Ariane, liens de retour, cases à cocher, liens de tableaux, sommaires', 'Site (écrans tactiles)',
     "Cibles tactiles de 18 à 23 px de haut, cases à cocher de 20 px.", "Touchers ratés sur téléphone.", "Liens courts sans marge.",
     "Sur écran tactile : 24 px au moins (WCAG 2.5.8), cases à cocher de 24 px.", "Balayage : plus aucune cible sous 24 px (67 éléments avant).", "Corrigé"),
    ('UX-12', 'Moyen', 'Recherche de l\'en-tête, filtres d\'administration', 'Site (iPhone)',
     "Champs en 14-15 px : Safari zoome la page dès qu'on touche le champ.", "Mise en page décalée, retour au zoom à la main.",
     "Taille de police inférieure à 16 px.", "16 px sur écran tactile ; la recherche de l'en-tête occupe toute sa pilule.",
     "Revue CSS, balayage.", "Corrigé"),
    ('UX-13', 'Moyen', 'Mon compte → Se déconnecter', 'Site',
     "Après déconnexion, arrivée parfois sur la connexion au lieu de l'accueil (WEB-012 intermittent).",
     "Parcours confus.", "Course entre l'annonce de fin de session et la navigation.",
     "Rechargement de l'accueil après la déconnexion ; bouton inactif pendant l'envoi.", "WEB-012 (campagne d'audit).", "Corrigé"),
    ('UX-14', 'Moyen', 'Feuille « Signaler », écrans qui défilent', 'iOS',
     "Le clavier pouvait recouvrir « Précisions » et « Envoyer », et les champs bas des écrans.",
     "Saisie à l'aveugle, bouton inaccessible.", "Pas d'ajustement au clavier dans la feuille et le cadre commun.",
     "Feuille au-dessus du clavier ; cadre commun qui garde le champ actif visible.",
     "Revue de code ; essai réel à faire (R4).", "Corrigé, à confirmer sur téléphone"),
    ('UX-15', 'Moyen', 'Administration → catalogue', 'Site',
     "Un double clic sur « Enregistrer » pouvait créer deux familles ou deux métiers.", "Doublons dans le catalogue.",
     "Bouton actif pendant l'envoi.", "Bouton inactif pendant l'envoi, second envoi ignoré.", "Revue de code.", "Corrigé"),
    ('UX-16', 'Mineur', 'Devis', 'Site',
     "La page d'envoi de devis s'ouvrait pour le client (le serveur refusait l'envoi).", "Confusion.",
     "Pas de contrôle du rôle à l'affichage.", "Message « Seul le prestataire de cette réservation peut envoyer un devis ».",
     "ETAT-002 (page devis).", "Corrigé"),
    ('UX-17', 'Mineur', 'Espace prestataire → prestation', 'Site',
     "Prestation introuvable : formulaire vide, comme pour une nouvelle.", "Création involontaire.",
     "Absence non traitée.", "« Prestation introuvable » et lien vers « Mes prestations ».", "Revue de code.", "Corrigé"),
    ('UX-18', 'Mineur', 'Mon compte', 'Site',
     "Lecture ratée : « Appareils connectés » et « Personnes bloquées » disparaissaient.", "Information de sécurité absente sans explication.",
     "Échec traité comme une liste vide.", "Message et « Réessayer » dans chaque section.", "ETAT-002.", "Corrigé"),
    ('UX-19', 'Mineur', 'Administration, accueil', 'Site',
     "Texte en 11 px (titres du menu d'administration, « Bientôt sur », graphiques).", "Lecture difficile.",
     "Tailles en dessous de l'échelle typographique.", "12 px au moins.", "Balayage : plus aucun texte sous 12 px (8 avant).", "Corrigé"),
    ('UX-20', 'Mineur', 'Fiche prestataire', 'Site',
     "« Nouveau sur Presta Konnect » écrit deux fois.", "Texte inutile.", "Même message en tête et dans les avis.",
     "« Aucun avis » dans la section des avis.", "Revue.", "Corrigé"),
    ('UX-21', 'Mineur', 'Inscription, nouveau mot de passe', 'Site, iOS, Android',
     "La règle du mot de passe n'était qu'un texte d'exemple, qui disparaît dès la première lettre.", "Règle oubliée, refus à l'envoi.",
     "Indication placée dans le placeholder.", "Règle visible sous le champ et liée à lui pour les lecteurs d'écran.", "MDP-002.", "Corrigé"),
    ('UX-22', 'Mineur', 'Tous les champs de l\'appli', 'iOS, Android',
     "Champs sans nom pour VoiceOver et TalkBack ; nouveau mot de passe sans indication pour le trousseau iOS.",
     "Lecteur d'écran imprécis ; pas de mot de passe proposé par iOS.", "Libellé non transmis au champ.",
     "Le libellé devient le nom du champ ; textContentType « newPassword ».", "Revue de code.", "Corrigé"),
    ('UX-23', 'Mineur', 'Accueil', 'Site (téléphone)',
     "Familles de métiers sur une colonne, chacune avec sa liste : accueil de 7,7 écrans de haut à 390 px (6,6 après le lot 1).", "Défilement long.",
     "Mise en page d'ordinateur réduite.", "Deux familles par ligne, sans la liste (une touche la montre).", "Balayage.", "Corrigé : 5,6 écrans au lieu de 7,7"),
    ('UX-24', 'Mineur', 'Devenir prestataire', 'Site',
     "Avec un compte client, la phrase « Votre compte actuel est un compte client… » apparaissait deux fois.", "Texte répété.",
     "Régression introduite par le lot 1 de cet audit : l'appel à l'action répété en bas de page.",
     "En bas de page, seulement les boutons ; l'explication reste en tête.",
     "Parcours historique (redirections), qui l'a détectée.", "Corrigé"),
]

# Balayage (344 mesures) : avant le lot 1 (5/10, 14 h) et après le lot 3 (5/10, 17 h 46).
MESURES = [
    ('Pages plus larges que l’écran', '3', '0'),
    ('Éléments qui sortent de l’écran', '7', '0'),
    ('Cibles tactiles de moins de 24 px (éléments distincts)', '67', '0'),
    ('Textes de moins de 12 px', '8', '0'),
    ('Images déformées', '0', '0'),
    ('Erreurs de console, hors la page 404 voulue', '0', '0'),
]
# Page, mots (à 1280 px), hauteur à 390 px en écrans : avant, après.
DENSITE = [
    ('Accueil', 579, 330, 7.7, 5.6),
    ('Devenir prestataire', 247, 142, 2.6, 2.4),
]

# Ce qui reste, et pourquoi.
RESTANTS = [
    ('R1', 'Firefox non testé', "Le navigateur de test de Firefox n'est pas installé ; le télécharger demande votre accord.", 'Équipe technique'),
    ('R2', 'Connexion sous Safari en HTTPS', "WebKit refuse les cookies « Secure » en local (WEB-020) ; à vérifier sur le site en ligne.", 'Équipe'),
    ('R3', 'Essais humains sur téléphones', "VoiceOver, TalkBack, envoi de photos et de PDF, caméra, sur iPhone et Android réels (build 13).", 'Testeurs'),
    ('R4', 'Clavier sur les écrans connectés de l’appli', "Correctif UX-14 vérifié par revue de code ; la connexion au simulateur demande de changer son clavier (accord).", 'Testeurs (build 13)'),
    ('R5', 'Mode hors ligne', "Le site n'a pas de mode hors ligne : une page pas encore ouverte ne s'affiche pas sans réseau. À décider.", 'Produit'),
    ('R6', 'Administration sur téléphone', "Utilisable (tableaux en cartes, menu), mais pensée pour l'ordinateur.", 'Produit'),
    ('R7', 'Correctif iOS du mot de passe', "Le module mot-de-passe s'appuie sur une méthode interne de React Native : à revérifier à chaque mise à jour de React Native.", 'Équipe technique'),
    ('R8', 'Activation du CAPTCHA', "Après la build 13, dans Supabase, avec la clé secrète.", 'Équipe'),
    ('R9', 'Double authentification de l’équipe (ANO-010)', "À décider et à activer.", 'Équipe'),
    ('R10', 'Adresse e-mail non modifiable (ANO-042)', "À développer : changement d'adresse avec double confirmation.", 'Équipe technique'),
    ('R11', 'Conservation et purges (ANO-041), supervision (ANO-014)', "Après validation juridique des durées ; alertes à mettre en place.", 'Équipe, juriste'),
    ('R12', 'Paiement de l’acompte', "Non implémenté (SCRUM-11, SCRUM-98) : aucune donnée bancaire collectée aujourd'hui.", 'Produit'),
    ('R13', 'Recherche en 4G lente', "Contenu affiché en 2,52 s, à la limite du seuil « bon » (2,5 s) : à surveiller, et à mesurer sur le site en ligne.", 'Équipe technique'),
]


TITRES = {
    'UX-01': 'Mot de passe impossible à relire', 'UX-02': 'Trop de texte', 'UX-03': 'Écran vide pendant le chargement',
    'UX-04': '« Créer ma fiche » proposé à tort', 'UX-05': 'Mot de passe effacé après « Masquer »',
    'UX-06': 'Administration plus large que l’écran', 'UX-07': '« Introuvable » affiché pour une panne',
    'UX-08': 'Messages : échec silencieux', 'UX-09': 'Prestation sans fiche : « Enregistrer » sans effet',
    'UX-10': 'Connexion coupée non signalée', 'UX-11': 'Cibles tactiles trop petites', 'UX-12': 'Safari zoome sur les champs',
    'UX-13': 'Déconnexion : mauvaise page d’arrivée', 'UX-14': 'Clavier qui recouvre les champs',
    'UX-15': 'Double enregistrement dans le catalogue', 'UX-16': 'Page de devis ouverte au client',
    'UX-17': 'Prestation inconnue : formulaire vide', 'UX-18': 'Sections de « Mon compte » qui disparaissent',
    'UX-19': 'Texte en 11 px', 'UX-20': 'Texte en double sur la fiche', 'UX-21': 'Règle du mot de passe cachée',
    'UX-22': 'Champs sans nom pour les lecteurs d’écran', 'UX-23': 'Accueil trop long sur téléphone',
    'UX-24': 'Explication en double sur « Devenir prestataire »',
}


def blocs_problemes(gravite: str) -> str:
    lignes = [p for p in PROBLEMES if p[1] == gravite]
    if not lignes:
        return '_Aucun._\n'
    return '\n'.join(
        f"#### {i} · {TITRES[i]}\n\n"
        f"- **Page** : {page}\n- **Plateforme** : {pf}\n- **Description** : {desc}\n- **Impact utilisateur** : {impact}\n"
        f"- **Cause** : {cause}\n- **Correction effectuée** : {corr}\n- **Test effectué** : {test}\n- **Résultat** : {res}\n"
        for i, _, page, pf, desc, impact, cause, corr, test, res in lignes
    )


def tableau_synthese() -> str:
    return '| ID | Gravité | Problème | Plateforme | Résultat |\n|---|---|---|---|---|\n' + ''.join(
        f'| {p[0]} | {p[1]} | {TITRES[p[0]]} | {p[3]} | {p[9]} |\n' for p in PROBLEMES
    )


def tableau_restants() -> str:
    return '| | Sujet | Pourquoi | Qui |\n|---|---|---|---|\n' + ''.join(f'| {i} | {s} | {p} | {q} |\n' for i, s, p, q in RESTANTS)


def tableau_mesures() -> str:
    return '| Mesure | Avant le lot 1 | Après le lot 3 |\n|---|---|---|\n' + ''.join(f'| {m} | {a} | {b} |\n' for m, a, b in MESURES)


def baisse(avant: float, apres: float) -> str:
    return f'−{round((avant - apres) / avant * 100)} %'


def nombre(x: float) -> str:
    return str(x).replace('.', ',')


def tableau_densite() -> str:
    return '| Page | Mots, avant | Mots, après | Hauteur à 390 px, avant | Hauteur à 390 px, après |\n|---|---|---|---|---|\n' + ''.join(
        f'| {p} | {ma} | {mb} ({baisse(ma, mb)}) | {nombre(ha)} écrans | {nombre(hb)} écrans ({baisse(ha, hb)}) |\n' for p, ma, mb, ha, hb in DENSITE
    )


def remplacer(texte: str, cle: str, contenu: str) -> str:
    return re.sub(rf'(<!-- {cle} -->\n).*?(<!-- /{cle} -->)', lambda m: m.group(1) + contenu + m.group(2), texte, flags=re.S)


def etat(p) -> str:
    return 'à confirmer' if 'confirmer' in p[9] else 'corrigé' if p[9].startswith('Corrigé') else 'ouvert'


def ecrire():
    rapport = ICI / 'rapport-ux.md'
    texte = rapport.read_text()
    for g in GRAVITES:
        texte = remplacer(texte, g, blocs_problemes(g))
    texte = remplacer(texte, 'synthese', tableau_synthese())
    texte = remplacer(texte, 'restants', tableau_restants())
    texte = remplacer(texte, 'balayage', tableau_mesures())
    texte = remplacer(texte, 'densite', tableau_densite())
    rapport.write_text(texte)
    donnees = {
        'gravites': {g: sum(1 for p in PROBLEMES if p[1] == g) for g in GRAVITES},
        'etats': {g: {e: sum(1 for p in PROBLEMES if p[1] == g and etat(p) == e) for e in ('corrigé', 'à confirmer', 'ouvert')} for g in GRAVITES},
        'problemes': [{'id': p[0], 'gravite': p[1], 'titre': TITRES[p[0]], 'page': p[2], 'plateforme': p[3], 'description': p[4], 'impact': p[5], 'cause': p[6], 'correction': p[7], 'test': p[8], 'resultat': p[9], 'etat': etat(p)} for p in PROBLEMES],
        'restants': [{'id': r[0], 'sujet': r[1], 'pourquoi': r[2], 'qui': r[3]} for r in RESTANTS],
        'mesures': MESURES,
        'densite': DENSITE,
    }
    (ICI / 'ux.json').write_text(json.dumps(donnees, ensure_ascii=False, indent=1))
    # Le tableau de bord de l'audit embarque les mêmes données (page autonome, sans requête).
    tableau = ICI.parent / '2026-10-01' / 'tableau-de-bord.html'
    page = tableau.read_text()
    page = re.sub(r'(/\* ux \*/).*?(/\* /ux \*/)', lambda m: f"{m.group(1)} const UX = {json.dumps({k: donnees[k] for k in ('gravites', 'etats', 'mesures', 'densite')} | {'problemes': [{k: p[k] for k in ('id', 'gravite', 'titre', 'plateforme', 'etat')} for p in donnees['problemes']], 'restants': donnees['restants']}, ensure_ascii=False)}; {m.group(2)}", page, flags=re.S)
    tableau.write_text(page)
    print(json.dumps(donnees['gravites'], ensure_ascii=False), len(PROBLEMES), 'problèmes,', len(RESTANTS), 'restants')


if __name__ == '__main__':
    ecrire()
