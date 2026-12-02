# Annonce de la version 0.5 aux comptes existants — plan

> **Plan, à construire et tester en recette dans une PR distincte** (05/11/2026, revue Codex
> `plan-publication-05`). Rien n'est développé ici : aucune migration, aucun envoi groupé réel,
> aucune acceptation automatique. Le délai de 15 jours (CGU, article 2) part de la **première
> présentation réelle** de cette annonce à chaque compte ; la date d'effet est arbitrée par l'avocat.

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
