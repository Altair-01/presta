# 08 — Base de données, sauvegardes et reprise

## 1. Intégrité et migrations

| Contrôle | Résultat |
|---|---|
| RLS sur chaque table | 44 / 44 tables de `public` (vérifié en base) |
| Contraintes | clés étrangères, unicités (avis par réservation, signalement ouvert, slugs…), bornes sur chaque colonne texte (règle de l'audit du 23/09) ; vérifiées par pgTAP |
| Concurrence | `12_reservations_concurrence` (pgTAP) et `08-fraude` (Playwright) : 5 confirmations ou réservations directes simultanées sur un créneau de capacité 1 → une seule passe |
| Migrations | 89 fichiers ; production à jour jusqu'à `20261013150000` ; `20261016100000` (correction de cet audit) **à pousser** |
| Compatibilité | migrations additives ; les builds distribuées (≤ 23) restent compatibles (nouveaux champs facultatifs, `nom_complet` conservé) |
| Index des clés étrangères | 5 index ajoutés (`envois_push`, `envois_email` ×2, `erreurs_applicatives`, `demandes_donnees`) — ANO-049 |
| Garde de déploiement | `controles.sh` refuse de compiler si une migration locale manque en production |

## 2. Sauvegardes — constat

| Élément | État |
|---|---|
| Offre Supabase | **Gratuite** (organisation « Altair-01's Org ») |
| Sauvegardes automatiques | **Aucune accessible** (API : 0 sauvegarde, PITR inactif) |
| Sauvegardes manuelles | `pousser-migrations.sh` : schéma + données `public` et `auth` **avant chaque migration** → `~/Developer/presta-cles/sauvegardes/<date>/` (5 dernières : 09, 13 ×3, 15/10 ; 5,2 Mo) |
| Fichiers (photos, documents, pièces jointes) | **Aucune sauvegarde** |
| Emplacement | un seul ordinateur, non chiffré au-delà du disque, pas de copie hors site |
| Mise en veille | un projet gratuit peut être suspendu après une période d'inactivité |

**RPO actuel** : jusqu'à la dernière migration (plusieurs jours) pour la base ; **perte totale**
pour les fichiers. **RTO** : non mesuré en conditions réelles (voir test ci-dessous).

## 3. Test de restauration (exécuté le 16/10, environnement local)

Sauvegarde du 15/10 12:52 restaurée dans une base temporaire du conteneur local : structure
complète (schémas `public`, `auth`, `storage`, `extensions`, `vault`) puis données de production.

- Données chargées **sans erreur**.
- Comptes comparés à la production (lecture seule) : **identiques** sur 11 tables (13 comptes,
  13 profils, 9 fiches, 9 prestations, 13 réservations, 22 messages, 2 avis, 31 notifications,
  88 catégories, 23 entrées de journal, 17 événements de réservation).
- Constat : le schéma seul (`schema.sql`) ne se restaure pas dans une base nue — il dépend des
  objets de Supabase (`auth.uid()`, publication temps réel). **Procédure de reprise réelle** : nouveau
  projet Supabase → `supabase db push` (migrations du dépôt) → chargement de `donnees.sql`.
- Base temporaire et copies supprimées après le test.

## 4. Recommandations

| Priorité | Action | Responsable |
|---|---|---|
| **P1** | Passer le projet en **offre Pro** (sauvegardes quotidiennes 7 jours, pas de mise en veille), dans une organisation **au nom de l'entreprise** ; envisager le PITR selon le RPO retenu | Khady Drame (paiement) |
| **P1** | Sauvegarder les **fichiers** (buckets `fiches`, `profils`, `messages`, `litiges`) : export périodique hors Supabase | Développeur |
| P2 | Copie chiffrée des sauvegardes hors de l'ordinateur (stockage de l'entreprise) | Entreprise |
| P2 | Fixer RPO / RTO avec la responsable (proposition : RPO 24 h, RTO 4 h) et répéter la reprise une fois par trimestre | Responsable produit |
| P3 | `perf-admin.sql` remis à jour pendant l'audit (slug, second facteur) | Fait |

`docs/exploitation/retour-arriere.md` décrit le retour arrière du site, de la base et des applis.
