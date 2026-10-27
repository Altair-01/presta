# Parcours utilisateurs — actuels, problèmes, cibles

27/10/2026. Les numéros C1… renvoient aux constats de `01-audit-fonctionnel.md`.

## A. Client

| Étape | Aujourd'hui | Problème | Cible |
|---|---|---|---|
| Découverte | Accueil = recherche (quoi, où, quand), familles, populaires lus en base | — | inchangé |
| Recherche | Cartes avec état du jour, tri « disponibles d'abord » | C1 : « Disponible ce jour » pour qui n'a publié aucun horaire, et classé devant ceux qui en ont | « À confirmer » distinct de « Disponible » ; les horaires publiés passent devant |
| Fiche | 14 prochains jours : libre, complet, fermé | C1 : « Libre » sans horaires publiés | « À confirmer » + phrase « n'a pas encore publié ses horaires » ; le jour reste choisissable |
| Demande | Créneau vérifié en base, questions du métier, série, urgence | Formulaire complet ; long pour certains métiers (hors bêta) | inchangé |
| Attente | « Réponse attendue avant … », « Vue par le prestataire » | C2 : sur une date passée, le texte reste « réponse attendue » | « La date est passée sans réponse » ; « Annuler ma demande » reste possible |
| Sans réponse | À 48 h : notification « l'équipe est prévenue » | C3 : le prestataire, lui, n'est pas relancé | Relance du prestataire avant l'échéance et à l'échéance |
| Devis | Lignes, total, validité ; accepter = confirmer | Acceptation sur date passée : message « créneau pris » trompeur | Message exact (« la date est passée ») |
| Confirmée → messagerie | Coordonnées démasquées, fil | Changer la date : impossible (C4) | P1 : demande de report bilatérale |
| Réalisation → clôture | Déclaration, 72 h, tacite, litige | — | P1 : historique certifié visible (C5) |
| Avis | Après `terminee`, un seul | — | inchangé |
| Nouvelle réservation | Favoris, puis nouvelle demande | Aucun raccourci depuis une prestation passée | P1 : « Réserver à nouveau » (tarif et créneau revérifiés) |

## B. Prestataire

| Étape | Aujourd'hui | Problème | Cible |
|---|---|---|---|
| Inscription, vérification | Dossier minimal, pièces effacées à la validation | — | inchangé |
| Fiche, prestations, tarifs | Prix fixe / unité / heure / fourchette / devis, options, questions | — | inchangé (PDF du devis en P1) |
| Disponibilités | Semaine type + exceptions | Sans semaine type, tous ses jours s'affichent « libres » (C1) : rien ne l'incite à en publier | Fiche et recherche disent « À confirmer » ; ses horaires publiés le font remonter |
| Demande reçue | Notification, e-mail, liste en tête | C3 : aucune relance avant l'échéance | Rappel quand il reste peu de temps, puis à l'échéance |
| Réponse | Confirmer / Refuser / Devis | C2 : « Confirmer » proposé sur une date passée, puis erreur « déjà confirmé pour une autre réservation » | Date passée : plus de « Confirmer », explication, « Refuser » pour clore ; erreurs exactes (date passée, jour fermé, créneau pris) |
| Suivi | Liste Réservations, Profil | Pas de vue « aujourd'hui / à traiter » (C6) | P1 : tableau de bord |
| Clôture | Déclarer terminé, suivi de l'échéance | — | inchangé |

## C. Administrateur

Modules : vérifications, prestataires, utilisateurs, réservations (avec clôture et historique), litiges,
modération, signalements, données personnelles, journal, sécurité, supervision, paramètres. Toutes les
lectures passent par `admin_*` avec `exiger()`, second facteur exigé.

| Point | Constat | Cible |
|---|---|---|
| Demandes sans réponse | Notification à l'équipe à 48 h | inchangé ; la relance du prestataire (C3) réduit ces cas |
| Demandes à date passée | Restent `en_attente` sans fin | Décision produit : clore automatiquement ou laisser l'équipe trancher (voir roadmap, D2) |
