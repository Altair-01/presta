# 07 — Performance et capacité

Mesurer d'abord : aucun test de charge sur la production. Mesures en production limitées à
quelques requêtes isolées (5 par page) ; charge et volume uniquement sur la base **locale**.

## 1. Seuils retenus

Produit grand public au Sénégal, majoritairement sur téléphone et réseau mobile :

| Indicateur | Seuil |
|---|---|
| LCP (pages publiques, 4G lente) | < 2,5 s |
| CLS | < 0,1 |
| TTFB des pages (production, Europe → client) | médiane < 600 ms |
| Lecture d'administration (volume réaliste) | < 1 s |
| JavaScript initial d'une page publique | < 200 Ko compressés (objectif) |

## 2. Mesures

### Site — campagne d'audit (site compilé en production, base locale, Chromium)

| Page | LCP local | LCP 4G lente | CLS | Poids (dont JS) |
|---|---|---|---|---|
| `/` | 84 ms | 704 ms | 0,008 | 370 Ko (274 Ko) |
| `/recherche` | 92 ms | 1 432 ms | 0 | 370 Ko (274 Ko) |
| `/categories` | 64 ms | 896 ms | 0 | 375 Ko (273 Ko) |
| fiche prestataire | 104 ms | 900 ms | 0 | 466 Ko (369 Ko) |
| `/connexion` | 28 ms | 724 ms | 0 | 456 Ko (369 Ko) |

→ **Tous sous les seuils de LCP et CLS.**

### Site — production (16/10, 5 requêtes par page)

| Page | TTFB médian | TTFB max | HTML (compressé) |
|---|---|---|---|
| `/` | 398 ms | 1 590 ms (démarrage à froid) | 15,6 Ko |
| `/recherche` | 387 ms | 633 ms | 11,0 Ko |
| `/services` | 369 ms | 601 ms | 11,7 Ko |
| `/dakar` | 357 ms | 482 ms | 9,5 Ko |
| `/aide` | 309 ms | 331 ms | 9,2 Ko |
| `/api/sante` | 319 ms (base : 30 ms) | 897 ms | — |

JavaScript chargé par l'accueil en production : **316 Ko compressés (1 Mo brut, 15 fichiers)** —
au-dessus de l'objectif. Les deux plus gros morceaux :
- client Supabase **avec le temps réel** (≈ 239 Ko bruts) chargé pour tout visiteur ;
- dictionnaire **anglais** complet (≈ 165 Ko bruts) chargé aussi en français.

### Base — volume réaliste (local : 50 000 comptes, 5 000 fiches, 200 000 réservations, 600 000 messages, 300 000 notifications, 1 000 000 d'événements d'authentification)

33 lectures d'administration chronométrées (`scripts/perf-admin.sql`, remis à jour pendant
l'audit) : **toutes sous 1 s**. Les plus lentes : recherche de réservations 824 ms, zones 718 ms,
sécurité 540 ms, statistiques 365 j 516 ms. Médiane ≈ 60 ms.

### Concurrence et intégrité sous accès simultanés (local)

`08-fraude` : 5 confirmations simultanées sur un créneau de capacité 1, 10 demandes simultanées,
devis accepté deux fois, avis en double, 5 réservations directes au même instant → une seule
opération passe à chaque fois (verrous et contraintes en base).

## 3. Pagination, index, cache

- Listes paginées (conversations 30, messages 50, réservations 50, notifications 100, admin côté
  serveur) ; recherche indexée en trigrammes ; 5 index de clés étrangères ajoutés (ANO-049).
- Photos : vignettes de 640 px pour les cartes, cache d'un an, noms immuables ; photo de profil
  ≤ 800 px, bannière ≤ 2000 px.
- Pas de cache des réponses de l'API (choix de sécurité, ANO-023).

## 4. Quotas et limites à surveiller (offre gratuite)

Supabase gratuit : 500 Mo de base, 1 Go de fichiers, 5 Go de bande passante, connexions limitées,
mise en veille possible. Vercel Hobby : quotas d'exécution et usage non commercial. Twilio : non
actif. Limites Auth : e-mails 30/h, SMS 30/h. **Passer en offres payantes avant l'ouverture
publique** (voir 08 et 10).

## 5. Recommandations

| Priorité | Action |
|---|---|
| P2 | Charger le client Supabase et le temps réel **à la demande** (pages connectées) plutôt que dans la mise en page commune |
| P2 | Charger le dictionnaire anglais seulement pour une page en anglais |
| P3 | Réduire les démarrages à froid (fonctions Vercel) : offre Pro / régions, ou page d'accueil plus statique |
| P3 | Index trigrammes sur la recherche admin des réservations si elle dépasse 1 s en production |
