# Annonce de la version 0.5 aux comptes existants — plan

> **Plan, à construire et tester en recette dans une PR distincte** (05/11/2026, revue Codex
> `plan-publication-05`). Aucun envoi groupé réel, aucune acceptation automatique. Le délai de
> 15 jours (CGU, article 2) part de la **première présentation réelle** de cette annonce à chaque
> compte ; la date d'effet est arbitrée par l'avocat.

## État (06/11/2026) : construit, en brouillon

Branche `feat/annonce-0-5`. Texte proposé à l'éditrice : `annonce-0.5-texte.md`.

- **Serveur** (`20261106100000_annonce_conditions.sql`, tests `supabase/tests/40`) :
  `annonces_conditions` (texte FR / EN, `publiee_le` nul = brouillon, `date_effet` **ou**
  `delai_jours`) et `annonces_presentations` (première présentation : canal, build ; fermeture :
  canal) — RLS, aucune écriture par l'API, **aucune colonne « acceptée »**.
  `mon_annonce_conditions()` (l'annonce à montrer, avec la date d'effet du compte et le délai
  relatif), `noter_annonce_conditions(v, 'presentee' | 'fermee', canal, pour, build)` (rien
  d'autre ; `pour` = le compte qui a vu l'annonce, refusé s'il n'est pas celui de la session : hint
  `annonce_autre_compte` ; rend la date d'effet du compte). **Date d'effet** (`annonce_date_effet`,
  revue du 06/11/2026) : la date fixe, sinon le jour à Dakar de la première présentation
  *enregistrée* plus le délai. Tant que la présentation n'est pas enregistrée, un délai ne donne
  aucune date : les écrans annoncent « 15 jours après la première présentation », puis la date
  rendue par la note. Une annonce chargée avant minuit à Dakar et présentée après n'annonce donc
  jamais la veille (`supabase/tests/40`, tests des écrans). `admin_publier_annonce_conditions(v, raison)` (Super Admin,
  journalisée, une notification `annonce` par compte concerné, nombre gardé dans
  `annonces_conditions.notifiees`, **refusée sans date d'effet arbitrée** : hint
  `annonce_sans_date`), suivi en nombres `admin_annonce_conditions_suivi(v)` (« notifiés » = ceux
  de cette version). Le type `annonce` ne part ni en push ni en e-mail. Concerné = version
  acceptée différente de la 0.5 (0.4, ou aucune) ; `profils` n'est jamais écrit.
- **Présentée = réellement vue.** Site : le bandeau à moitié à l'écran (`IntersectionObserver`)
  et la page visible (`visibilityState`). Application : onglet Accueil affiché (`useIsFocused`,
  les onglets étant montés d'avance), appli au premier plan, au moins la moitié de la carte dans
  la fenêtre (`measureInWindow`, revérifiée au défilement) ; une mesure qui revient après un
  changement d'onglet ou un passage en arrière-plan ne compte pas. Charger l'annonce ne note rien.
- **Changement de compte** : chaque lecture et chaque note portent leur compte ; une réponse
  arrivée après un changement de compte ou une déconnexion est ignorée, une note en attente d'un
  compte n'est jamais envoyée sous la session d'un autre (site : composant remonté par compte).
- **File d'envoi** (revue Codex R33-1) : une seule boucle, `viderFile()` de `@presta/schemas`, pour
  le site et l'application. Elle relit la file à chaque tour : une fermeture faite pendant l'envoi
  de « présentée » part à la suite, la note d'un nouveau compte aussi, sous son compte. Arrêt sur
  erreur réseau (reprise au retour du réseau ou au premier plan), sans nouvel essai en boucle.
  Application (revue Codex R33-3) : quand le serveur confirme une date ou une fermeture pour le
  compte actif, les lectures déjà en cours sont invalidées. Une lecture partie avant
  l'acquittement (retour au premier plan pendant l'envoi) ne retire plus la date confirmée et ne
  rouvre plus une annonce fermée. Le site n'a pas ce cas : il ne relit pas l'annonce côté
  navigateur.
- **Site** : bandeau en tête des pages d'un compte concerné (`components/AnnonceConditions.tsx`),
  liens vers les quatre textes et vers la version 0.4 ; la notification mène à `/conditions`.
- **Application** : carte en tête de l'accueil (`components/AnnonceConditions.tsx`,
  `lib/annonce.ts`, numéro de build noté) ; la notification ouvre les conditions.
- **Version 0.4 consultable** : `/conditions/0.4`, `/confidentialite/0.4`, `/mentions-legales/0.4`
  (`docs/legal/archives/0.4/`, compilées par `scripts/juridique.mjs`, `VERSION_PRECEDENTE` dans
  `@presta/schemas`) ; `noindex`, canonique vers la version applicable, bandeau « version
  précédente » et lien vers la 0.5. Texte **réellement publié** en dernier sous le numéro 0.4 : source `169843b`, que
  le site compilait à l'identique (`4a674e8`, artefact publié `6aecd642…`). Comparé au texte
  compilé de `4a674e8` : identique au caractère près pour les trois textes, une fois ramenés à
  `/<texte>` les liens que l'archive dirige vers `/<texte>/0.4` (un dans les mentions, un dans les
  CGU). La correction de l'hébergeur écrite le 05/11/2026 (commit `6291152`, Netlify et Vercel)
  n'a **jamais été publiée** sous le numéro 0.4 : elle n'est pas dans l'archive, et le texte
  applicable (0.5) la porte (revue Codex R33-2, 06/11/2026). Le détail des
  cookies n'existe qu'en 0.5. Ouvertes en mode « construction », comme les autres textes.
- **Hors ligne** : la note attend en mémoire (aucune clé de stockage nouvelle, donc rien à ajouter
  au détail des cookies) et repart au retour du réseau (site) ou au premier plan (application).
- **Builds déjà distribuées** (vérifié avec le code de `main`, edee681, sur simulateur) : pas de
  carte ; la notification `annonce` s'affiche dans la couleur de repli, et la toucher la marque lue
  sans rien ouvrir. Son texte dit donc où trouver les conditions, au lieu de « touchez pour lire ».
- **Reste ouvert** : la durée de mise en ligne de l'archive, et s'il faut signaler, à côté du
  texte 0.4 tel que publié, que l'hébergeur qu'il nomme n'était plus exact (question 7 de
  `annonce-0.5-texte.md`) ; le suivi donne
  des nombres, pas de date d'effet par compte. Essais menés sur la base locale (comptes jetables),
  pas sur le backend de recette distant.

## Ce que l'annonce doit faire

- Informer, sans recueillir d'acceptation : fermer l'annonce n'est **jamais** une acceptation, et
  rien n'est écrit dans `profils.conditions_version`.
- Dire : version (0.5), date d'effet pour ce compte, résumé des changements, liens vers les
  textes 0.5 (mentions, CGU, politique, cookies) et vers la version 0.4 précédente, consultable
  pendant la transition.
- En français et en anglais (langue du compte, `langue_de()` côté serveur ; `t()` / `tm()` côté
  écrans), clients et prestataires.
- Site : bandeau en tête des pages connectées, refermable. Application : carte en tête de
  l'accueil, et notification dans l'écran Notifications (type connu de la build, ou repli
  générique des builds anciennes, qui ne doivent jamais tomber sur un type inconnu).

## Trace de présentation (distincte d'une acceptation)

- Table à créer (migration à part, RLS dès sa création, droits explicites) : personne, version
  annoncée, canal (site, build), première présentation, fermeture éventuelle ; insertion par une
  fonction serveur, aucune écriture directe par l'API ; aucune colonne « acceptée ».
- La date d'effet d'un compte = première présentation + 15 jours (ou la date arbitrée par
  l'avocat) ; un compte jamais présenté n'a pas encore de date d'effet calculée.
- Builds anciennes : sans carte d'annonce, seule la notification les atteint ; leur trace est
  « notification écrite », pas « présentée » — le dire tel quel dans le suivi.

## Tests en recette avant production

- Client et prestataire, français et anglais ; site et application (simulateur iOS, émulateur
  Android) ; hors ligne puis reprise ; deux appareils pour un même compte (la première
  présentation compte une fois) ; build actuelle et build ancienne (repli du type de
  notification).
- Vérifier : aucune écriture de `conditions_version`, aucune acceptation enregistrée, trace
  écrite une seule fois, liens 0.5 et 0.4 accessibles, fermeture sans effet juridique.
- Backend de recette uniquement, sorties e-mail et push neutralisées ; **aucun envoi groupé réel**
  pendant les essais. Un push seul ne prouve pas l'information de tous les comptes.

## Suivi

- Nombre de comptes présentés, non encore présentés, et date d'effet par compte (lecture
  équipe, `admin_*` journalisée).
- Mise en production seulement après validation des textes par l'éditrice et arbitrage de la
  date par l'avocat.
