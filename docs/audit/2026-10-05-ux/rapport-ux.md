# Presta Konnect — audit UX/UI du 5 octobre 2026

Site (public, espaces client et prestataire, administration), application iOS et
application Android. Point de départ : deux retours de testeurs, **« Trop de texte sur
le site »** et **« Pas de possibilité de lecture du mot de passe lorsqu'on l'a
saisi »**. Tout a été mesuré sur la base locale ; rien n'a touché la production.

Les tableaux de problèmes et de restes sont produits par `registre_ux.py` (source unique) :
`python3 docs/audit/2026-10-05-ux/registre_ux.py`.

## En bref

- **Les deux retours des testeurs sont traités.** Le mot de passe s'affiche et se masque
  sur les six écrans qui le demandent (site et applis), sans jamais perdre la saisie.
  L'accueil a 43 % de mots en moins, et « Devenir prestataire » aussi.
- **24 problèmes** : 0 bloquant, 6 importants, 9 moyens, 9 mineurs. **Tous corrigés** ;
  un seul (UX-14, clavier sur iPhone) reste à confirmer sur un vrai téléphone.
- **Aucune règle métier modifiée**, aucune information obligatoire retirée, aucune
  donnée personnelle ajoutée.
- **Ce qui reste** (section 7) : essais sur de vrais téléphones, mode hors
  ligne (à décider), et les sujets déjà connus de l'audit du 1er octobre.

- **Tests** : campagne d'audit (145 tests), 30 parcours historiques, balayage de
  344 mesures, simulateur iPhone et émulateur Android. Quatre échecs sont apparus en
  cours de route, tous expliqués en section 6 :
  - une vraie régression de cet audit (UX-24), corrigée ;
  - un test trop rapide pour Safari, corrigé sans rien masquer ;
  - deux causes liées à l'environnement : une machine chargée et une compilation à
    froid.

## 1. Périmètre et méthode

| Moyen | Ce qu'il couvre |
|---|---|
| Balayage automatique (`e2e/audit/20-ux-balayage.spec.ts`) | 63 pages, pour 5 profils : visiteur, client, prestataire vérifié, prestataire en attente, Super Admin. Les 15 pages publiques sont mesurées sur 9 tailles d'écran (320, 360, 375, 390, 430, 768, 1024, 1280 et 1920 px). Les pages connectées le sont sur 4 tailles (320, 390, 768 et 1280 px), plus 1920 px pour l'administration. Cela fait **344 mesures**. À chaque mesure, il relève les débordements, les éléments hors écran, le texte coupé, les cibles de moins de 24 px, le texte de moins de 12 px, les images déformées, les erreurs de console et les statuts HTTP, ainsi que le nombre de mots et la hauteur en écrans. |
| Tests ciblés | Mots de passe (MDP-001 à 005), états des écrans et rôles (ETAT-001 à 005, ROLE-UI × 5), navigateurs (NAV-001 à 004 sous WebKit). |
| Non-régression | Les 30 parcours historiques et toute la campagne d'audit du 1er octobre (sécurité, autorisations, sessions, accessibilité, performance, confidentialité, CAPTCHA), rejoués après chaque lot. |
| Applis | Build de production sur le simulateur iPhone SE (le plus petit écran d'iPhone en vente), APK de production sur l'émulateur Android, toutes deux branchées sur la base locale. |
| Lecture du code | Formulaires (29 boutons d'envoi), états des écrans, composants communs. |

Corrections faites dans les composants communs autant que possible :
`ChampMotDePasse` et `Chargement` (site), `Champ` et `Screen` (applis), la feuille de
style globale, et la règle `estIntrouvable()`.

## 2. Synthèse des problèmes

<!-- synthese -->
| ID | Gravité | Problème | Plateforme | Résultat |
|---|---|---|---|---|
| UX-01 | Important | Mot de passe impossible à relire | Site, iOS, Android | Corrigé |
| UX-02 | Important | Trop de texte | Site | Corrigé : accueil −43 % de mots, « Devenir prestataire » −43 % |
| UX-03 | Important | Écran vide pendant le chargement | Site | Corrigé |
| UX-04 | Important | « Créer ma fiche » proposé à tort | Site | Corrigé |
| UX-05 | Important | Mot de passe effacé après « Masquer » | iOS | Corrigé |
| UX-06 | Important | Administration plus large que l’écran | Site (ordinateur portable) | Corrigé |
| UX-07 | Moyen | « Introuvable » affiché pour une panne | Site | Corrigé |
| UX-08 | Moyen | Messages : échec silencieux | Site | Corrigé |
| UX-09 | Moyen | Prestation sans fiche : « Enregistrer » sans effet | Site | Corrigé |
| UX-10 | Moyen | Connexion coupée non signalée | Site | Corrigé |
| UX-11 | Moyen | Cibles tactiles trop petites | Site (écrans tactiles) | Corrigé |
| UX-12 | Moyen | Safari zoome sur les champs | Site (iPhone) | Corrigé |
| UX-13 | Moyen | Déconnexion : mauvaise page d’arrivée | Site | Corrigé |
| UX-14 | Moyen | Clavier qui recouvre les champs | iOS | Corrigé, à confirmer sur téléphone |
| UX-15 | Moyen | Double enregistrement dans le catalogue | Site | Corrigé |
| UX-16 | Mineur | Page de devis ouverte au client | Site | Corrigé |
| UX-17 | Mineur | Prestation inconnue : formulaire vide | Site | Corrigé |
| UX-18 | Mineur | Sections de « Mon compte » qui disparaissent | Site | Corrigé |
| UX-19 | Mineur | Texte en 11 px | Site | Corrigé |
| UX-20 | Mineur | Texte en double sur la fiche | Site | Corrigé |
| UX-21 | Mineur | Règle du mot de passe cachée | Site, iOS, Android | Corrigé |
| UX-22 | Mineur | Champs sans nom pour les lecteurs d’écran | iOS, Android | Corrigé |
| UX-23 | Mineur | Accueil trop long sur téléphone | Site (téléphone) | Corrigé : 5,6 écrans au lieu de 7,7 |
| UX-24 | Mineur | Explication en double sur « Devenir prestataire » | Site | Corrigé |
<!-- /synthese -->

## 3. Problèmes par gravité

Chaque fiche donne la page, la plateforme, la description, l'impact pour la personne, la
cause, la correction, le test et le résultat.

### CRITIQUE : bloquants

<!-- Bloquant -->
_Aucun._
<!-- /Bloquant -->

### Importants

<!-- Important -->
#### UX-01 · Mot de passe impossible à relire

- **Page** : Connexion, inscription, nouveau mot de passe
- **Plateforme** : Site, iOS, Android
- **Description** : Retour des testeurs : impossible de relire le mot de passe saisi.
- **Impact utilisateur** : Erreurs de saisie, connexions ratées, mots de passe mal choisis.
- **Cause** : Champs de mot de passe sans bouton d'affichage.
- **Correction effectuée** : Bouton Afficher / Masquer sur les six écrans qui demandent un mot de passe (connexion, inscription, nouveau mot de passe ; site et appli), dans les composants communs ChampMotDePasse et Champ : masqué par défaut, bouton qui ne soumet rien, valeur gardée, focus gardé dans le champ, cible de 44 px, libellé pour les lecteurs d'écran, autocomplete inchangé, œil d'Edge masqué.
- **Test effectué** : MDP-001 à 005, NAV-002 (Safari), simulateur iPhone, émulateur Android.
- **Résultat** : Corrigé

#### UX-02 · Trop de texte

- **Page** : Accueil, Devenir prestataire, textes juridiques, fiche
- **Plateforme** : Site
- **Description** : Retour des testeurs : trop de texte sur le site.
- **Impact utilisateur** : Lecture découragée, parcours ralentis, informations clés noyées.
- **Cause** : Blocs qui se répètent (promesses, démarche, deux publics), paragraphes d'exemples, détails en vrac.
- **Correction effectuée** : Divulgation progressive : une ligne par promesse et par étape, blocs redondants retirés, trois métiers par famille (deux colonnes sans liste sur téléphone), questions repliées sur « Devenir prestataire » avec l'action en tête, sommaire replié sur les textes juridiques, doublon « Nouveau sur Presta Konnect » remplacé par « Aucun avis ». Aucune information obligatoire retirée : le détail est dans l'aide et les textes.
- **Test effectué** : Balayage 20-ux-balayage (mots, hauteur en écrans).
- **Résultat** : Corrigé : accueil −43 % de mots, « Devenir prestataire » −43 %

#### UX-03 · Écran vide pendant le chargement

- **Page** : Pages connectées (cadre commun et 10 pages)
- **Plateforme** : Site
- **Description** : Écran vide (ni titre ni message) pendant le chargement, et jusqu'à 8 s quand le réseau lâche.
- **Impact utilisateur** : La personne croit la page cassée ou ses données perdues.
- **Cause** : Emplacement de chargement vide ; le client Supabase réessaie trois fois (1, 2, 4 s) avant de rendre l'erreur.
- **Correction effectuée** : Composant Chargement : indicateur visible, « La connexion est lente » après 5 s, puis l'erreur avec « Réessayer ».
- **Test effectué** : ETAT-002, ETAT-005.
- **Résultat** : Corrigé

#### UX-04 · « Créer ma fiche » proposé à tort

- **Page** : Espace prestataire → Ma fiche
- **Plateforme** : Site
- **Description** : Lecture ratée : « Créer ma fiche » proposé à un prestataire qui en a déjà une.
- **Impact utilisateur** : Le prestataire croit sa fiche disparue et en recrée une.
- **Cause** : Erreur de lecture confondue avec l'absence de fiche.
- **Correction effectuée** : Message « Impossible de charger ces informations » et « Réessayer » ; le formulaire n'apparaît qu'après une lecture réussie.
- **Test effectué** : ETAT-005.
- **Résultat** : Corrigé

#### UX-05 · Mot de passe effacé après « Masquer »

- **Page** : Connexion, inscription, nouveau mot de passe
- **Plateforme** : iOS
- **Description** : Détecté en testant UX-01 : après « Masquer », la première lettre tapée effaçait tout le mot de passe.
- **Impact utilisateur** : Saisie perdue, contraire à la règle « ne jamais perdre la valeur saisie ».
- **Cause** : Comportement d'iOS pour un champ qui redevient masqué ; React Native ne le corrige pas.
- **Correction effectuée** : Module natif local modules/mot-de-passe : au masquage pendant la saisie, le texte est réinséré comme tapé.
- **Test effectué** : Simulateur : « bonjour », afficher, masquer, « b » → « bonjourb ».
- **Résultat** : Corrigé

#### UX-06 · Administration plus large que l’écran

- **Page** : Administration : utilisateurs, fiche prestataire
- **Plateforme** : Site (ordinateur portable)
- **Description** : À 1280 px, la page débordait de 186 px (utilisateurs) et 50 px (fiche prestataire).
- **Impact utilisateur** : Défilement horizontal de toute la page, en-tête et filtres décalés.
- **Cause** : Colonne de contenu sans borne : un tableau large l'élargissait.
- **Correction effectuée** : Colonne bornée (minmax(0, 1fr)) : le tableau défile dans son cadre.
- **Test effectué** : Balayage : 0 débordement sur 344 mesures.
- **Résultat** : Corrigé
<!-- /Important -->

### Moyens

<!-- Moyen -->
#### UX-07 · « Introuvable » affiché pour une panne

- **Page** : Litige, avis à laisser
- **Plateforme** : Site
- **Description** : Lecture ratée : « Litige introuvable », « Réservation introuvable ».
- **Impact utilisateur** : Inquiétude ; la personne croit la réservation supprimée.
- **Cause** : Panne réseau confondue avec l'absence de donnée.
- **Correction effectuée** : Règle commune estIntrouvable() : « introuvable » seulement si la donnée n'existe pas, sinon l'erreur avec « Réessayer ».
- **Test effectué** : ETAT-002.
- **Résultat** : Corrigé

#### UX-08 · Messages : échec silencieux

- **Page** : Messages
- **Plateforme** : Site
- **Description** : Lecture ratée : seul le titre « Messages » s'affichait.
- **Impact utilisateur** : La personne croit n'avoir aucune conversation.
- **Cause** : Échec ignoré.
- **Correction effectuée** : Chargement visible puis erreur avec « Réessayer ».
- **Test effectué** : ETAT-002.
- **Résultat** : Corrigé

#### UX-09 · Prestation sans fiche : « Enregistrer » sans effet

- **Page** : Espace prestataire → nouvelle prestation
- **Plateforme** : Site
- **Description** : Sans fiche, le formulaire s'affichait et « Enregistrer » ne faisait rien.
- **Impact utilisateur** : Saisie perdue, aucune explication.
- **Cause** : Absence de fiche non traitée à l'affichage.
- **Correction effectuée** : « Créez d'abord votre fiche » avec le lien, avant toute saisie.
- **Test effectué** : Revue de code, ETAT-005.
- **Résultat** : Corrigé

#### UX-10 · Connexion coupée non signalée

- **Page** : Toutes les pages
- **Plateforme** : Site
- **Description** : Connexion coupée : rien ne le signalait.
- **Impact utilisateur** : Actions qui échouent sans raison apparente.
- **Cause** : Pas de suivi de l'état du réseau.
- **Correction effectuée** : Bandeau « Hors ligne : vérifiez votre connexion » tant que le réseau manque.
- **Test effectué** : ETAT-004, NAV-004 (Safari).
- **Résultat** : Corrigé

#### UX-11 · Cibles tactiles trop petites

- **Page** : Pied de page, fil d'Ariane, liens de retour, cases à cocher, liens de tableaux, sommaires
- **Plateforme** : Site (écrans tactiles)
- **Description** : Cibles tactiles de 18 à 23 px de haut, cases à cocher de 20 px.
- **Impact utilisateur** : Touchers ratés sur téléphone.
- **Cause** : Liens courts sans marge.
- **Correction effectuée** : Sur écran tactile : 24 px au moins (WCAG 2.5.8), cases à cocher de 24 px.
- **Test effectué** : Balayage : plus aucune cible sous 24 px (67 éléments avant).
- **Résultat** : Corrigé

#### UX-12 · Safari zoome sur les champs

- **Page** : Recherche de l'en-tête, filtres d'administration
- **Plateforme** : Site (iPhone)
- **Description** : Champs en 14-15 px : Safari zoome la page dès qu'on touche le champ.
- **Impact utilisateur** : Mise en page décalée, retour au zoom à la main.
- **Cause** : Taille de police inférieure à 16 px.
- **Correction effectuée** : 16 px sur écran tactile ; la recherche de l'en-tête occupe toute sa pilule.
- **Test effectué** : Revue CSS, balayage.
- **Résultat** : Corrigé

#### UX-13 · Déconnexion : mauvaise page d’arrivée

- **Page** : Mon compte → Se déconnecter
- **Plateforme** : Site
- **Description** : Après déconnexion, arrivée parfois sur la connexion au lieu de l'accueil (WEB-012 intermittent).
- **Impact utilisateur** : Parcours confus.
- **Cause** : Course entre l'annonce de fin de session et la navigation.
- **Correction effectuée** : Rechargement de l'accueil après la déconnexion ; bouton inactif pendant l'envoi.
- **Test effectué** : WEB-012 (campagne d'audit).
- **Résultat** : Corrigé

#### UX-14 · Clavier qui recouvre les champs

- **Page** : Feuille « Signaler », écrans qui défilent
- **Plateforme** : iOS
- **Description** : Le clavier pouvait recouvrir « Précisions » et « Envoyer », et les champs bas des écrans.
- **Impact utilisateur** : Saisie à l'aveugle, bouton inaccessible.
- **Cause** : Pas d'ajustement au clavier dans la feuille et le cadre commun.
- **Correction effectuée** : Feuille au-dessus du clavier ; cadre commun qui garde le champ actif visible.
- **Test effectué** : Revue de code ; essai réel à faire (R4).
- **Résultat** : Corrigé, à confirmer sur téléphone

#### UX-15 · Double enregistrement dans le catalogue

- **Page** : Administration → catalogue
- **Plateforme** : Site
- **Description** : Un double clic sur « Enregistrer » pouvait créer deux familles ou deux métiers.
- **Impact utilisateur** : Doublons dans le catalogue.
- **Cause** : Bouton actif pendant l'envoi.
- **Correction effectuée** : Bouton inactif pendant l'envoi, second envoi ignoré.
- **Test effectué** : Revue de code.
- **Résultat** : Corrigé
<!-- /Moyen -->

### Mineurs

<!-- Mineur -->
#### UX-16 · Page de devis ouverte au client

- **Page** : Devis
- **Plateforme** : Site
- **Description** : La page d'envoi de devis s'ouvrait pour le client (le serveur refusait l'envoi).
- **Impact utilisateur** : Confusion.
- **Cause** : Pas de contrôle du rôle à l'affichage.
- **Correction effectuée** : Message « Seul le prestataire de cette réservation peut envoyer un devis ».
- **Test effectué** : ETAT-002 (page devis).
- **Résultat** : Corrigé

#### UX-17 · Prestation inconnue : formulaire vide

- **Page** : Espace prestataire → prestation
- **Plateforme** : Site
- **Description** : Prestation introuvable : formulaire vide, comme pour une nouvelle.
- **Impact utilisateur** : Création involontaire.
- **Cause** : Absence non traitée.
- **Correction effectuée** : « Prestation introuvable » et lien vers « Mes prestations ».
- **Test effectué** : Revue de code.
- **Résultat** : Corrigé

#### UX-18 · Sections de « Mon compte » qui disparaissent

- **Page** : Mon compte
- **Plateforme** : Site
- **Description** : Lecture ratée : « Appareils connectés » et « Personnes bloquées » disparaissaient.
- **Impact utilisateur** : Information de sécurité absente sans explication.
- **Cause** : Échec traité comme une liste vide.
- **Correction effectuée** : Message et « Réessayer » dans chaque section.
- **Test effectué** : ETAT-002.
- **Résultat** : Corrigé

#### UX-19 · Texte en 11 px

- **Page** : Administration, accueil
- **Plateforme** : Site
- **Description** : Texte en 11 px (titres du menu d'administration, « Bientôt sur », graphiques).
- **Impact utilisateur** : Lecture difficile.
- **Cause** : Tailles en dessous de l'échelle typographique.
- **Correction effectuée** : 12 px au moins.
- **Test effectué** : Balayage : plus aucun texte sous 12 px (8 avant).
- **Résultat** : Corrigé

#### UX-20 · Texte en double sur la fiche

- **Page** : Fiche prestataire
- **Plateforme** : Site
- **Description** : « Nouveau sur Presta Konnect » écrit deux fois.
- **Impact utilisateur** : Texte inutile.
- **Cause** : Même message en tête et dans les avis.
- **Correction effectuée** : « Aucun avis » dans la section des avis.
- **Test effectué** : Revue.
- **Résultat** : Corrigé

#### UX-21 · Règle du mot de passe cachée

- **Page** : Inscription, nouveau mot de passe
- **Plateforme** : Site, iOS, Android
- **Description** : La règle du mot de passe n'était qu'un texte d'exemple, qui disparaît dès la première lettre.
- **Impact utilisateur** : Règle oubliée, refus à l'envoi.
- **Cause** : Indication placée dans le placeholder.
- **Correction effectuée** : Règle visible sous le champ et liée à lui pour les lecteurs d'écran.
- **Test effectué** : MDP-002.
- **Résultat** : Corrigé

#### UX-22 · Champs sans nom pour les lecteurs d’écran

- **Page** : Tous les champs de l'appli
- **Plateforme** : iOS, Android
- **Description** : Champs sans nom pour VoiceOver et TalkBack ; nouveau mot de passe sans indication pour le trousseau iOS.
- **Impact utilisateur** : Lecteur d'écran imprécis ; pas de mot de passe proposé par iOS.
- **Cause** : Libellé non transmis au champ.
- **Correction effectuée** : Le libellé devient le nom du champ ; textContentType « newPassword ».
- **Test effectué** : Revue de code.
- **Résultat** : Corrigé

#### UX-23 · Accueil trop long sur téléphone

- **Page** : Accueil
- **Plateforme** : Site (téléphone)
- **Description** : Familles de métiers sur une colonne, chacune avec sa liste : accueil de 7,7 écrans de haut à 390 px (6,6 après le lot 1).
- **Impact utilisateur** : Défilement long.
- **Cause** : Mise en page d'ordinateur réduite.
- **Correction effectuée** : Deux familles par ligne, sans la liste (une touche la montre).
- **Test effectué** : Balayage.
- **Résultat** : Corrigé : 5,6 écrans au lieu de 7,7

#### UX-24 · Explication en double sur « Devenir prestataire »

- **Page** : Devenir prestataire
- **Plateforme** : Site
- **Description** : Avec un compte client, la phrase « Votre compte actuel est un compte client… » apparaissait deux fois.
- **Impact utilisateur** : Texte répété.
- **Cause** : Régression introduite par le lot 1 de cet audit : l'appel à l'action répété en bas de page.
- **Correction effectuée** : En bas de page, seulement les boutons ; l'explication reste en tête.
- **Test effectué** : Parcours historique (redirections), qui l'a détectée.
- **Résultat** : Corrigé
<!-- /Mineur -->

## 4. Les deux retours des testeurs

### 4.1 « Trop de texte sur le site »

La correction suit la **divulgation progressive** :

- **Niveau 1, toujours visible** : à quoi sert la page et l'action principale.
- **Niveau 2, à une touche** : le détail. C'est le cas des métiers d'une famille sur
  téléphone, des questions de « Devenir prestataire » et du sommaire des textes
  juridiques.
- **Niveau 3, sur sa propre page** : le texte complet (aide, conditions, confidentialité).

Rien d'obligatoire n'a été retiré. Les mentions légales, les règles de vérification et
de paiement, et ce que voient les clients restent présents, au niveau 2 ou 3. Seuls
deux types de texte sont partis : les phrases d'introduction qui répétaient le titre, et
les messages en double.

<!-- densite -->
| Page | Mots, avant | Mots, après | Hauteur à 390 px, avant | Hauteur à 390 px, après |
|---|---|---|---|---|
| Accueil | 579 | 330 (−43 %) | 7,7 écrans | 5,6 écrans (−27 %) |
| Devenir prestataire | 247 | 142 (−43 %) | 2,6 écrans | 2,4 écrans (−8 %) |
<!-- /densite -->

### 4.2 « Pas de possibilité de lecture du mot de passe »

| Exigence | Site (`ChampMotDePasse`) | Applis (`Champ`) | Vérifié par |
|---|---|---|---|
| Masqué par défaut | `type="password"` | `secureTextEntry` | MDP-001, simulateur, émulateur |
| Bouton Afficher / Masquer | Œil dans le champ | Œil dans le champ | MDP-001 à 003, NAV-002 |
| Saisie jamais perdue | Même champ, seul le type change | Même champ ; sur iPhone, module natif `mot-de-passe` (UX-05) | MDP-001, NAV-002, simulateur (« bonjour » → afficher → masquer → « b » = « bonjourb ») |
| Le bouton n'envoie pas le formulaire | `type="button"` | Bouton séparé | MDP-003 |
| Le curseur reste dans le champ | Le clic ne lui prend pas le focus | — | MDP-005 (au doigt) |
| Grande cible, icône alignée | 48 px de large, hauteur du champ | 44 × 44 | Balayage |
| Nom pour les lecteurs d'écran | « Afficher le mot de passe » / « Masquer le mot de passe », lié au champ (`aria-controls`) | Même nom (`accessibilityLabel`) | MDP-004 |
| Clavier | Tabulation, Entrée ou Espace | — | MDP-004 |
| Gestionnaires de mots de passe | `autocomplete` `current-password` ou `new-password`, `name="password"` | `autoComplete` et `textContentType` (`password`, `newPassword`) | Lecture du code |
| Pas de correction automatique | Majuscule, correction et orthographe coupées | Idem | Lecture du code |
| Règle visible | Sous le champ, liée au champ (`aria-describedby`) | Sous le champ | MDP-002 |
| Un seul œil sous Edge | Œil d'Edge masqué (`::-ms-reveal`) | — | Lecture du code (Edge non lancé) |

## 5. Domaines audités

### 5.1 Affichage, toutes tailles d'écran

<!-- balayage -->
| Mesure | Avant le lot 1 | Après le lot 3 |
|---|---|---|
| Pages plus larges que l’écran | 3 | 0 |
| Éléments qui sortent de l’écran | 7 | 0 |
| Cibles tactiles de moins de 24 px (éléments distincts) | 67 | 0 |
| Textes de moins de 12 px | 8 | 0 |
| Images déformées | 0 | 0 |
| Erreurs de console, hors la page 404 voulue | 0 | 0 |
<!-- /balayage -->

Les libellés réservés aux lecteurs d'écran (classe `visuellement-cache`) sont exclus du
« texte coupé » : leur masquage visuel est voulu.

### 5.2 iPhone et Android

- **Mot de passe** : voir 4.2. Sur iPhone, le module natif `modules/mot-de-passe`
  empêche iOS d'effacer la saisie quand le champ redevient masqué (UX-05).
- **Clavier** : le cadre commun des écrans (`Screen`) garde le champ actif au-dessus du
  clavier, et la feuille « Signaler » remonte avec lui (UX-14). Sur l'iPhone SE, à la
  connexion, le clavier recouvre en partie « Se connecter » ; le bouton reste
  atteignable en faisant défiler.
- **Zones de sécurité** (encoche, barre d'accueil) : gérées par
  `react-native-safe-area-context` dans le cadre commun, la barre d'onglets et les
  écrans plein écran.
- **Lecteurs d'écran** : chaque champ porte son libellé (UX-22) ; l'œil a un nom et un
  rôle de bouton.
- **Contrôlé** : sur le simulateur iPhone SE, l'introduction, l'accueil, le profil, la
  connexion et une fiche, ainsi que le mot de passe ; sur l'émulateur Android, le mot de
  passe. **Reste à faire sur de vrais téléphones** : VoiceOver, TalkBack, envoi de
  photos et clavier sur les écrans connectés (R3, R4).

### 5.3 Administration

- **Ordinateur** : plus aucun débordement ; un tableau large défile dans son cadre
  (UX-06).
- **Écran tactile** : filtres en 16 px, liens des tableaux et fil d'Ariane de 24 px au
  moins, titres du menu en 12 px.
- **Téléphone** : utilisable (menu, tableaux), mais pensé pour l'ordinateur (R6).
- **États** : les 17 pages de l'administration disent qu'elles chargent, puis affichent
  un message et « Réessayer » si le serveur ne répond pas (ETAT-003).
- **Catalogue** : le double enregistrement est corrigé (UX-15).

### 5.4 Rôles et permissions

Six rôles d'équipe : Super Admin, Admin, Modération, Support, Finance, Opérations.

- **Interface (ROLE-UI)** : pour chacun des cinq rôles autres que Super Admin, le test
  lit ses permissions en base. Il vérifie que le menu montre exactement les pages
  permises, que chaque page permise s'ouvre, que les autres affichent « Accès refusé »,
  et qu'aucune ne reste blanche.
- **Serveur** : il refuse de lui-même, quelle que soit l'interface (AUTHZ-001 à 021,
  WEB-005 à 007, SES-011 et 014). Un contrôle à l'écran n'est jamais la seule
  protection.

### 5.5 Formulaires

- **Double envoi** : 29 boutons d'envoi passés en revue. 18 se désactivent pendant
  l'envoi. Sur les 11 autres :
  - 3 lancent une recherche, qui n'enregistre rien ;
  - 1 est le « Réessayer » d'une page d'erreur ;
  - 6 ouvrent une confirmation qui bloque elle-même le double envoi ;
  - 1 était un vrai trou, dans le catalogue : il est corrigé (UX-15).

  Un double clic sur « Envoyer » ne produit qu'un message (WEB-010).
- **Erreurs** : annoncées et liées au champ (A11Y-006) ; règle du mot de passe visible
  (UX-21) ; saisies invalides refusées sans créer de compte (WEB-009).
- **Saisie conservée** : en cas de perte de réseau, un message s'affiche, puis l'envoi
  part au retour du réseau (WEB-015) ; un enregistrement interrompu ne vide pas le
  planning (WEB-021, WEB-022).

### 5.6 États des écrans

| État | Ce que voit la personne | Tests |
|---|---|---|
| Chargement | Un indicateur, puis « La connexion est lente. Le chargement continue… » après 5 s | WEB-014, ETAT-002 |
| Erreur | Un message et « Réessayer », jamais un écran blanc ni un faux « introuvable » | ETAT-002 (10 pages client), ETAT-003 (17 pages d'administration), ETAT-005 (7 écrans prestataire), WEB-016 |
| Vide | Pourquoi c'est vide, et quoi faire | ETAT-001 (5 listes d'un compte neuf) |
| Hors ligne | Un bandeau, qui disparaît au retour du réseau | ETAT-004, NAV-004 |
| Permission refusée | « Accès refusé » (administration), ou une explication (compte client sur l'espace prestataire, client sur la page de devis) | ROLE-UI, WEB-005 à 007, parcours historiques |
| Session expirée | Session fermée par le serveur, retour à la connexion, puis à la page demandée | WEB-004, WEB-013, SES-010, SES-011 |
| Succès | Confirmations existantes, inchangées | Parcours historiques |

### 5.7 Authentification et session

Ce qui existe est décrit dans la documentation (sections 10 et 23) et testé par
SES-001 à 014, SES-099, CAPTCHA-001 à 004 et NAV-003. Cet audit ajoute trois choses :

- le mot de passe lisible sur demande ;
- l'arrivée sur l'accueil après la déconnexion (UX-13) ;
- des boutons de déconnexion inactifs pendant l'envoi.

Le CAPTCHA est en place côté site et applis. Il reste à l'exiger côté serveur après la
build 13 (R8).

### 5.8 Cookies et consentement

- **Cookies** (RGPD-001) : seulement ceux que la politique annonce. Ceux de la session
  sont HttpOnly et SameSite=Lax ; seul `langue` est posé par la page. Aucun cookie pour
  un visiteur qui ne se connecte pas et ne choisit pas de langue.
- **Tiers** (RGPD-002) : aucun tiers contacté par les pages publiques, sauf Cloudflare
  pour le CAPTCHA, sur les seuls formulaires d'identification.
- **Bandeau** : aucun bandeau de consentement, puisque seuls des cookies nécessaires
  sont posés. **À valider juridiquement.**
- **Cloudflare** : les cookies posés avec la clé de production restent **à vérifier**
  (documentation, section 22).

### 5.9 Accessibilité

- **Campagne** : axe-core (WCAG 2.1 AA) sur les pages publiques et connectées, clavier
  seul, affichage à 320 px (équivalent d'un zoom à 400 %), erreurs de formulaire,
  structure (A11Y-001 à 007).
- **Ajouts de cet audit** :
  - le nom de l'œil du mot de passe ;
  - la règle du mot de passe liée au champ ;
  - le chargement et le bandeau hors ligne annoncés aux lecteurs d'écran
    (`role="status"`) ;
  - des cibles de 24 px au moins et du texte de 12 px au moins ;
  - des champs nommés dans les applis.
- **Non fait** : un essai humain avec VoiceOver et TalkBack (R3).

### 5.10 Performance et console

Mesures du site en mode production, sur la base locale (PERF-001 à 004). Les seuils
sont les « bons » Web Vitals de Google : LCP (affichage du contenu principal) de 2,5 s
au plus, décalages de mise en page (CLS) de 0,1 au plus.

| Pages | LCP | CLS | Poids |
|---|---|---|---|
| Publiques, réseau local | 28 à 200 ms | 0 | 266 à 365 Ko |
| Publiques, 4G lente (150 ms, 1,6 Mbit/s) | 464 à 480 ms, sauf `/recherche` : **2,52 s** | 0 | 266 à 368 Ko |
| Connectées, client et administration (local, deux passages) | 228 ms à 1,4 s | 0,041 au plus | 273 à 389 Ko |

- **`/recherche` en 4G lente** : l'affichage est à la limite du seuil (2,52 s). Le test
  n'impose pas de seuil sur ce réseau ; c'est un point **à surveiller** (R13).
- **API** : la latence au 95e centile reste sous 300 ms en local (PERF-003), et
  50 recherches simultanées passent (PERF-004).
- **Console** : sur les 344 mesures du balayage, aucune exception JavaScript ni erreur
  de console, en dehors de la 404 voulue de `/page-inexistante`.
- **Composant de chargement** : il n'apparaît qu'au bout de 300 ms, pour ne pas faire
  clignoter les pages rapides.

### 5.11 Navigateurs

| Navigateur | Moteur | Couverture |
|---|---|---|
| Chrome (ordinateur), navigateur d'Android | Chromium | Toute la campagne, plus le balayage, en tailles de téléphone et d'ordinateur |
| Edge | Chromium | Même moteur que Chrome, non lancé ; son œil intégré est masqué pour n'en garder qu'un |
| Safari (Mac et iPhone) | WebKit | NAV-001 à 004, WEB-019 : parcours visiteur, mot de passe, CAPTCHA, hors ligne. La connexion se vérifie en HTTPS (R2) |
| Firefox | Gecko | Testé le 6 octobre : NAV-001 à 004, MDP-001 à 004, CAPTCHA-001 à 004 et la connexion (WEB-020), 13 tests réussis |

### 5.12 Cohérence du design system

- **Jetons** : couleurs (`--creme`, `--laiton`, `--surface`…), rayons et tailles,
  définis une fois dans `globals.css`.
- **Composants partagés** :
  - deux styles de bouton (`plein`, `vide`) ;
  - un seul composant de mot de passe par plateforme ;
  - un seul composant de chargement et d'erreur.
- **Typographie** : l'échelle ne descend plus sous 12 px.
- **Méthode** : les corrections ont été faites dans ces composants plutôt que page par
  page.

### 5.13 Parcours de bout en bout

- **30 parcours historiques**, sur ordinateur et téléphone : accès, inscription et
  connexion, redirections, recherche, réservation, calendrier, messages, blocage,
  litige, modération, mot de passe, anglais, accessibilité.
- **Campagne d'audit** : voir « Tests effectués ».

### 5.14 Tests négatifs

| Domaine | Tests |
|---|---|
| Saisies | Mauvais identifiants, formats invalides, données extrêmes (WEB-001 à 003, 008, 009, 017) |
| API | Sans session, faux jeton, jeton expiré ou modifié, charges mal formées, injection (API-001 à 018, SEC-006) |
| Fraude | Double réservation, devis accepté deux fois, montants absurdes (FRAUD-001 à 008) |
| Fichiers | Types interdits, type falsifié, noms malveillants, écrasement, quotas (UPL-001 à 010) |
| Réseau et serveur | Réseau coupé ou serveur indisponible (ETAT-002 à 005, WEB-015, WEB-016) |
| Mot de passe | Le bouton n'envoie rien (MDP-003) |

### 5.15 Sécurité et données

- **Données** : cet audit n'ajoute aucune donnée collectée.
- **Mot de passe** :
  - il ne s'affiche que sur demande ;
  - il n'apparaît jamais dans une adresse ni dans un journal ;
  - l'afficher ne change ni son nom ni son `autocomplete`, ce qui garde les
    gestionnaires de mots de passe fonctionnels.
- **Campagne de sécurité** : rejouée, avec la politique de contenu, le XSS, la
  redirection ouverte, les secrets et l'injection SQL (SEC-001 à 007).

### 5.16 Inventaire KYC et données personnelles

| Donnée | Qui | Où | Qui y accède |
|---|---|---|---|
| Pièce d'identité (recto, verso), photo avec la pièce | Prestataire, pour être vérifié | Compartiment privé `verification` | L'équipe habilitée (`providers.read`) ; chaque consultation est journalisée ; jamais les clients |
| NINEA ou registre, photos du dossier | Prestataire, facultatif | Compartiment privé `verification` | Idem |
| Nom, adresse e-mail, mot de passe (empreinte), téléphone facultatif | Tous | Supabase Auth et base | La personne ; l'équipe selon ses permissions |
| Lieu, date et détails des demandes ; messages et pièces jointes | Clients et prestataires | Base et compartiment privé `messages` | Les deux parties ; la modération ne voit que l'élément signalé |
| Jeton de notification de l'appareil | Si autorisé | Base (`appareils`) | Serveur |

Aucune donnée de localisation (GPS), aucune pièce d'identité du client. La durée de
conservation des pièces est annoncée mais **pas appliquée** (R11). Le détail complet
est dans la documentation, sections 11 et 19 à 21.

### 5.17 Inventaire des données de paiement

- **Aucun paiement en ligne.** Aucune donnée bancaire collectée ni stockée : ni carte,
  ni IBAN, ni compte de paiement mobile.
- **Montants** : ceux que l'on voit (estimation, prix convenu, devis) sont
  **déclaratifs**.
- **Acompte** : le champ `acompte_statut` vaut toujours « non payé ». Le paiement de
  l'acompte reste **à implémenter** (R12) : montant recalculé par le serveur,
  confirmation par webhook signé, seule une référence de transaction conservée
  (documentation, section 14).

## 6. Tests effectués et résultats

| Suite | Résultat |
|---|---|
| Campagne d'audit complète : 145 tests (Chromium, WebKit, format téléphone) | 141 réussis, 2 ignorés connus, 2 échecs au premier passage, expliqués ci-dessous puis réussis. Les 2 ignorés : SES-099 (pas de limite de débit en local ; réglage vu dans Supabase) et WEB-020 (WebKit refuse les cookies Secure en HTTP). |
| Rejeu : PERF-002 et les 7 tests WebKit | 6 réussis, 1 ignoré (WEB-020) |
| Firefox (6 octobre) : 13 tests | 13 réussis : affichage, mot de passe, CAPTCHA, connexion, hors ligne |
| Parcours historiques : 30 tests | Premier passage : 29 réussis, 1 échec (la régression UX-24, corrigée). Passage final : **30 réussis sur 30**. |
| Balayage : 344 mesures | Tous les compteurs à zéro : débordements, éléments hors écran, texte coupé, cibles de moins de 24 px, texte de moins de 12 px, images déformées. Seule erreur de console : la 404 voulue de `/page-inexistante`. |
| Simulateur iPhone SE, build de production | Mot de passe : afficher, masquer, saisie conservée (« bonjour » → « bonjourb »). Écrans : introduction, accueil, profil, connexion, fiche. |
| Émulateur Android, APK de production | Mot de passe : afficher, masquer, saisie conservée |
| Types et traductions | Types TypeScript du site et des applis : sans erreur. Traductions : 1 688 textes, aucun sans traduction. |

**Les échecs rencontrés en cours de route, et leur cause**

1. **Parcours historique « redirections »** : l'explication destinée aux comptes
   client apparaissait deux fois sur « Devenir prestataire ». C'est une vraie
   régression, introduite par le lot 1 de cet audit (UX-24) ; elle est corrigée.
2. **PERF-002** : `/admin/reservations` s'est affichée en 3,9 s, avec un premier
   octet reçu à 3,8 s. Le serveur répondait lentement parce que la machine était
   chargée : une recherche dans un fichier de 438 Mo tournait au même moment. Rejoué
   seul deux fois, le test donne 228 ms puis 244 ms. Ce n'est pas une régression.
3. **NAV-001 (Safari)** : les 36 messages de console concernaient tous des
   préchargements de Next.js (`?_rsc=`), annulés parce que le test changeait de page
   dès le chargement ; Safari signale certaines annulations comme des erreurs
   « access control checks ». Le diagnostic donne 0 erreur et 0 requête en échec
   quand les préchargements se terminent. Le test attend désormais leur fin, comme
   une personne qui lit la page ; une vraie erreur (JavaScript, ressource en échec)
   reste détectée.
4. **Parcours historique « accessibilité »** (second passage) : délai de 60 s dépassé
   en ouvrant les pages d'administration. Le serveur de développement compilait ces
   pages à froid, juste après la build de production. Rejoué seul, le test passe en
   11,6 s.

## 7. Problèmes restant à corriger

<!-- restants -->
| | Sujet | Pourquoi | Qui |
|---|---|---|---|
| R2 | Connexion sous Safari en HTTPS | WebKit refuse les cookies « Secure » en local (WEB-020) ; à vérifier sur le site en ligne. | Équipe |
| R3 | Essais humains sur téléphones | VoiceOver, TalkBack, envoi de photos et de PDF, caméra, sur iPhone et Android réels (build 13). | Testeurs |
| R4 | Clavier sur les écrans connectés de l’appli | Correctif UX-14 vérifié par revue de code ; la connexion au simulateur demande de changer son clavier (accord). | Testeurs (build 13) |
| R5 | Mode hors ligne | Le site n'a pas de mode hors ligne : une page pas encore ouverte ne s'affiche pas sans réseau. À décider. | Produit |
| R6 | Administration sur téléphone | Utilisable (tableaux en cartes, menu), mais pensée pour l'ordinateur. | Produit |
| R7 | Correctif iOS du mot de passe | Le module mot-de-passe s'appuie sur une méthode interne de React Native : à revérifier à chaque mise à jour de React Native. | Équipe technique |
| R8 | Activation du CAPTCHA | Après la build 13, dans Supabase, avec la clé secrète. | Équipe |
| R9 | Double authentification de l’équipe (ANO-010) | À décider et à activer. | Équipe |
| R10 | Adresse e-mail non modifiable (ANO-042) | À développer : changement d'adresse avec double confirmation. | Équipe technique |
| R11 | Conservation et purges (ANO-041), supervision (ANO-014) | Après validation juridique des durées ; alertes à mettre en place. | Équipe, juriste |
| R12 | Paiement de l’acompte | Non implémenté (SCRUM-11, SCRUM-98) : aucune donnée bancaire collectée aujourd'hui. | Produit |
| R13 | Recherche en 4G lente | Contenu affiché en 2,52 s, à la limite du seuil « bon » (2,5 s) : à surveiller, et à mesurer sur le site en ligne. | Équipe technique |
<!-- /restants -->

## 8. Documentation pour le conseil juridique

`docs/fonctionnement/presta-konnect-fonctionnement.md` décrit en 30 sections ce que le
code fait réellement : rôles, parcours, KYC, paiement, données collectées, stockées et
transmises, cookies, sessions, consentements, conservation, droits de l'équipe, et le
schéma des flux. Ce qui manque y est marqué **À implémenter**, **À décider** ou
**À valider juridiquement**. Rien n'y est présenté comme conforme : c'est au juriste de
le dire.
