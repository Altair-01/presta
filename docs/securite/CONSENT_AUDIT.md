# Consentement — Presta Konnect

## Constat

| Élément | Présent |
|---|---|
| Mesure d'audience (Google Analytics, Vercel Analytics, Plausible…) | non |
| Publicité, pixels, reciblage | non |
| Suivi d'erreurs tiers (Sentry…) | non |
| Polices ou scripts chargés depuis un tiers | non (tout est servi par le site) |
| Cookies non essentiels | non |

Les seuls cookies sont la session (strictement nécessaire) et la langue (préférence demandée par l'utilisateur). Aucun ne nécessite de consentement préalable : **pas de bannière cookies requise**, et en ajouter une serait trompeur.

## Consentements présents

- Acceptation des conditions et de la politique de confidentialité à l'inscription (`docs/legal`).
- Notifications : demande système, refusable, sans perte de fonctionnalité.
- Photos / caméra : demande système au moment de l'action.

## Règle pour la suite

Tout ajout d'un outil de mesure, de suivi d'erreurs ou d'un script tiers doit être précédé :
1. d'une mise à jour de la politique de confidentialité ;
2. d'un recueil de consentement (refus aussi simple que l'acceptation) si l'outil pose des cookies ou identifiants non essentiels ;
3. d'une mise à jour de la CSP (`src/proxy.ts`, `next.config.ts`).

## Statut : PASS
