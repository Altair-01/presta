# 04 — Protection des données et conformité

Constats **techniques** (vérifiés dans le code, la base et la configuration) séparés des points
**juridiques**, qui reviennent à l'avocat et à la Commission de protection des données personnelles
(CDP, loi n° 2008-12). Rien ici n'affirme une conformité.

Références : `docs/legal/03-politique-de-confidentialite.md`, `docs/legal/04-dossier-cdp.md`
(registre des traitements T1–T13), audit RGPD du 01/10 (`docs/audit/2026-10-01`, RGPD-001 à 012).

## 1. Inventaire des données (vérifié en base)

| Données | Où | Visibles par | Remarque |
|---|---|---|---|
| E-mail, mot de passe (empreinte) | Supabase Auth | la personne | jamais en clair |
| Nom, prénom, nom d'affichage, présentation, ville, région | `profils` | la personne ; les contreparties voient le nom | **ajout du 13/10** (prénom, nom, présentation…) |
| Photo de profil, bannière | bucket public `profils` | quiconque a l'URL (noms aléatoires, dossier non listable) | **ajout du 13/10** |
| Téléphone portable | `profils_contact` (privée) | la personne seule | **obligatoire à l'inscription depuis le 13/10** |
| Fiche prestataire, photos | `prestataires`, bucket public `fiches` | public | |
| Pièces d'identité, selfie, NINEA / RCCM (scan) | bucket privé `verifications` | prestataire + équipe (journalisé) | effacés à la validation ou 30 jours |
| Numéros NINEA / RCCM | `prestataires_entreprise` | **équipe seule** | |
| Réservations, devis, messages, pièces jointes | tables + bucket privé `messages` | les deux parties | coordonnées masquées avant confirmation |
| Avis | `avis` / vue `avis_publics` | public : prénom + initiales | |
| Notifications, jetons d'appareils | `notifications`, `appareils` | la personne | |
| Erreurs techniques | `erreurs_applicatives` | équipe | e-mails, numéros, jetons masqués ; 30 jours |
| Journal de l'équipe, historique des réservations | tables inaltérables | équipe ; parties pour l'historique | |

Vérifié en production : aucune de ces tables n'est lisible par un visiteur (voir 03).

## 2. Constats techniques

| Id | Constat | Gravité |
|---|---|---|
| DP-01 | **Durées de conservation non appliquées** au-delà de trois purges (erreurs 30 j, alertes 1 an, pièces d'identité 30 j). Notifications [12 mois], réservations / conversations [3 ans], signalements, litiges, journal [3 ans] : **aucune purge**. Les données ayant moins d'un mois, aucune durée n'est encore dépassée ; la première échéance (notifications) tombe vers septembre 2027. (ANO-041) | P3 aujourd'hui, à faire avant la première échéance |
| DP-02 | **Dossier CDP et politique en retard sur le produit** : téléphone désormais obligatoire (le dossier dit « facultatif ») ; photo de profil, bannière et présentation non décrites ; Twilio absent des sous-traitants (inactif) ; le dossier parle encore d'une purge des pièces à « [6] mois » alors qu'elles le sont à la validation / 30 jours. | P2 |
| DP-03 | **Formalité CDP** : toutes les cases de la section 6 du dossier sont décochées ; le dossier lui-même conditionne l'ouverture au public au **récépissé**. Statut du dépôt à confirmer. | **P1 pour l'ouverture au public** (pas pour une bêta fermée) |
| DP-04 | **Mentions légales publiées incomplètes** : adresse, NINEA, RCCM, téléphone entre crochets (bandeau « projet » affiché). | **P1 pour l'ouverture au public** |
| DP-05 | **Sauvegardes** : la politique annonce des sauvegardes techniques d'« environ 7 jours » ; en offre gratuite, Supabase n'en fait **aucune** accessible (voir 08). L'affirmation devra suivre le choix d'offre. | P2 |
| DP-06 | Adresse `donnees@prestakonnect.com` annoncée, non créée (à vérifier chez IONOS). Le module « Mes données » (site + appli) achemine les demandes vers l'équipe. | P3 |
| DP-07 | Permission **micro** iOS déclarée sans usage : retirée (build 24). | Corrigé |

Contrôles réussis : droit d'accès / copie / rectification / opposition (`demander_mes_donnees`,
E2E `profil.spec.ts`) ; suppression du compte (refus 409 si réservation en cours, sinon suppression
ou anonymisation — `test-compte.mjs` tout réussi après correction de SEC-02) ; aucun cookie ni
traceur au-delà des cookies de session strictement nécessaires (audit 01/10, RGPD-002) ; CAPTCHA
seul tiers sur les formulaires d'identification ; mesure d'audience **désactivée** ; journaux
d'erreurs masqués ; accès de l'équipe aux pièces journalisé et soumis au second facteur.

## 3. Transferts hors du Sénégal (constats)

Base et fichiers : Supabase, AWS **Francfort** ; site : Vercel **Francfort** (fonctions) + réseau
mondial ; e-mails : Resend, **Irlande** ; push : Expo / Apple / Google (**États-Unis**) ; CAPTCHA :
Cloudflare (**mondial**). Tous hors du Sénégal : relève de l'autorisation de transfert envisagée au
dossier CDP (section 4).

## 4. iOS — permissions et confidentialité

Permissions déclarées (build Release) : photothèque, appareil photo, ~~micro~~ (retiré). Textes mis
à jour le 15/10 (profil inclus). Manifeste de confidentialité : aucun suivi publicitaire, aucune
donnée collectée déclarée — **l'étiquette de confidentialité d'App Store Connect reste à remplir**
(ANO-025) avant la soumission publique.

## 5. À valider juridiquement (non tranché par cet audit)

1. Régime CDP : déclaration ou autorisation pour T3 (pièces d'identité) et pour les transferts.
2. Durées de conservation entre crochets (politique, section 7).
3. Base légale de la mesure d'audience avant activation.
4. Téléphone obligatoire à l'inscription : finalité et proportionnalité à décrire.
5. Mentions légales : informations de l'entreprise à compléter.
