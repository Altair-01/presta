# Détail des cookies

> **Version 0.5, applicable à sa publication** (date retenue par l'éditrice : 5 novembre 2026 ;
> comptes existants : 15 jours après leur information effective, date arbitrée par l'avocat,
> CGU article 2). Validation de l'éditrice et relecture
> de l'avocat en cours (`publication-0.5.md`, `00-note-au-client.md`).
> Liste vérifiée dans le code du site le 5 novembre 2026 : tout nouveau cookie s'ajoute ici avant sa
> mise en ligne.
> Version 0.5 — 5 novembre 2026.

**Dernière mise à jour** : 5 novembre 2026

Cette page complète la section 11 de la [politique de confidentialité](/confidentialite). Elle
liste chaque cookie que le site **prestakonnect.com** peut déposer sur votre appareil. Les
applications pour iPhone et Android n'utilisent pas de cookies.

## Cookies nécessaires au service

Ils font fonctionner le site et ne demandent pas votre accord. Les effacer dans votre
navigateur vous déconnecte.

| Cookie | Émetteur | Rôle | Durée | Lisible par les scripts de la page |
|---|---|---|---|---|
| `sb-…-auth-token` (parfois découpé en `.0`, `.1`…) | prestakonnect.com | Maintenir votre session une fois connecté | Jusqu'à la déconnexion, un an au plus | Non |
| `sb-…-auth-token-code-verifier`, `sb-…-auth-token-flows-code-verifier`, `sb-…-auth-token-flow-<empreinte>-code-verifier` | prestakonnect.com | Sécuriser le lien « mot de passe oublié » ou de confirmation d'adresse : prouver que le lien est ouvert depuis le navigateur qui l'a demandé | Un an au plus | Non |
| `presta-ouverture` | prestakonnect.com | Fermer la session au-delà de sa durée maximale, fixée par l'équipe | 90 jours au plus | Non |
| `presta-activite` | prestakonnect.com | Fermer la session après une période d'inactivité, fixée par l'équipe | 90 jours au plus | Non |
| `presta-apercu` | prestakonnect.com | Donner accès au site pendant une période de travaux, aux seules personnes qui ont reçu une clé d'aperçu | 30 jours | Non |

## Cookies qui retiennent vos choix

| Cookie | Émetteur | Rôle | Durée | Lisible par les scripts de la page |
|---|---|---|---|---|
| `langue` | prestakonnect.com | Retenir la langue choisie (français ou anglais) | Un an | Oui |
| `consentement` | prestakonnect.com | Retenir votre choix sur la mesure d'audience (accepter ou refuser) | Six mois, puis la question vous est reposée | Oui |

Vous changez ce choix à tout moment par le lien « Gérer les cookies » en bas de page.

## Stockage local du navigateur

Le site écrit aussi dans le stockage local du navigateur (`localStorage`), qui ne part pas avec les
requêtes :

| Clé | Rôle | Durée |
|---|---|---|
| `presta.langue` | Retenir la langue choisie dans le pied de page | Jusqu'à son effacement dans le navigateur |
| `presta.langue.serveur.<identifiant du compte>` | Éviter de renvoyer au serveur, à chaque visite, la langue de vos notifications | Jusqu'à son effacement dans le navigateur ; il reste après la déconnexion |

Rien n'est écrit dans le stockage de session ni dans une base locale (IndexedDB).

> **Constat du 05/11/2026** (parcours « mot de passe oublié », `e2e/inventaire-stockage.spec.ts`) :
> la bibliothèque de Supabase dépose **trois** cookies de vérification, et pour un an (durée bornée
> par le site), non « le temps de la réinitialisation » comme le disent les textes applicables 0.4.
> Correctif technique possible : borner ces cookies à quelques heures ; sinon, les textes disent un an.
>
> **Note technique** (05/11/2026) : la seconde clé contient l'identifiant du compte et n'est pas
> effacée à la déconnexion. À l'effacer à la déconnexion (correctif à faire), ou à le dire ainsi.

## Mesure d'audience

**Aucune mesure d'audience n'est active** : aucun outil de mesure n'est chargé, et seul votre choix
est retenu (cookie `consentement`). Une mesure activée plus tard ne le sera qu'avec votre accord,
et cette page la décrira auparavant. L'hébergeur du site, Netlify, ne dépose aucun cookie sur les
pages publiques (en-têtes des réponses relevés le 5 novembre 2026).

## Services tiers

Aucun cookie publicitaire ni de réseau social.

- **Photos des fiches** : elles sont servies par notre hébergeur de fichiers (Supabase), protégé
  par Cloudflare, qui peut tenter de déposer un cookie technique anti-abus (`__cf_bm`,
  30 minutes). La plupart des navigateurs le refusent d'office, car il vient d'un autre site
  que prestakonnect.com, sans conséquence sur l'affichage.
- **Vérification anti-robot** : sur les formulaires d'inscription, de connexion et de mot de
  passe oublié, elle s'exécute dans un cadre servi par Cloudflare (Turnstile), le temps de la
  vérification (politique de confidentialité, section 5). Ce cadre, d'origine
  `challenges.cloudflare.com`, écrit dans son propre stockage local une clé `cf.turnstile.u`
  (relevé du 5 novembre 2026 sur le site en ligne) ; elle n'est lisible que par Cloudflare. Son
  rôle et sa durée de conservation ne sont pas publiés par Cloudflare : [À CONFIRMER AUPRÈS DE
  CLOUDFLARE].

> **Relevé du 05/11/2026** (clé de production, visiteur sans compte, sans envoi de formulaire) :
> `cf.turnstile.u` dans le `localStorage` de `https://challenges.cloudflare.com` sur /connexion,
> /inscription et /mot-de-passe-oublie ; aucun cookie de Cloudflare sur prestakonnect.com. Valeur
> non relevée. Finalité et durée : non documentées par Cloudflare (question ouverte sur son forum
> communautaire, sans réponse officielle lue) ; à demander, ne rien affirmer d'ici là. Le test
> `e2e/inventaire-stockage.spec.ts` relève désormais le stockage de chaque cadre, avec son origine.
