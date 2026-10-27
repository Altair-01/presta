# D4 — Adresse précise communiquée à la confirmation

28/10/2026, branche `d4/adresse-privee`. Décision du 27/10 : avant confirmation, le prestataire voit de
quoi juger la faisabilité (quartier, commune) ; après, l'adresse. Partage anticipé possible, au choix du
client.

## Vecteurs traités

| Où l'adresse passait | Avant | Après |
|---|---|---|
| `reservations.lieu` | adresse saisie, lisible du prestataire dès la demande | la zone ; l'adresse à la confirmation |
| Réponse aux questions « lieu » des modèles (`reponses`, `reponses_libellees`) | lisible dès la demande | retirée ; rangée dans la table privée |
| Premier message du fil (`notifier_reservation`) | « Lieu : … » ou « Lieu de l'événement : … » | la zone seulement (les réponses « lieu » n'y sont plus) |
| E-mail de nouvelle demande (`details_reservation`) | `lieu` | la zone |
| Notification push de nouvelle demande | pas d'adresse | inchangé |
| Dossier de clôture (`cloturer`) | `lieu` | l'adresse (clôture = après confirmation : légitime) |
| Administration (`admin_reservations`) | `lieu` | zone avant confirmation ; l'équipe (`bookings.read`) peut lire l'adresse par `adresse_reservation` |

## Mécanisme (migration A, `20261028130000_adresse_privee.sql`)

- `reservations_adresses` (RLS, aucune écriture par l'API) : une adresse par réservation (série : la
  première date). Lecture : le client ; le prestataire si confirmée / terminée ou partage anticipé ;
  l'équipe avec `bookings.read`.
- Colonnes `reservations.zone` (120) et `partage_adresse`, envoyées par les nouvelles builds.
- `reservations_b_adresse` (avant insertion) : range `lieu` et les réponses « lieu » dans la table, met
  la zone dans `lieu`. `reservations_zz_adresse` (avant mise à jour du statut) : à la confirmation,
  `lieu` reprend l'adresse.
- `adresse_reservation(id)` : l'adresse si on a le droit, null sinon.

## Builds distribuées (≤ 27)

- Client : elles écrivent l'adresse dans `lieu` ; elle est rangée, rien ne casse. Le client ne revoit
  plus son adresse dans sa propre carte avant confirmation.
- Prestataire : avant confirmation, elles n'affichent plus de lieu (pas de zone non plus : elles ne
  savent pas l'envoyer) ; après, `lieu` porte l'adresse, comme avant.
- Nouvelles builds : champ « Quartier ou commune », bascule « Partager mon adresse dès la demande ».

## Reprise des données (migration B, `20261028140000_adresse_privee_reprise.sql`) — À VALIDER

Isolée : elle modifie des données de production.

- Cible : réservations **jamais confirmées** (en attente, refusées, annulées sans événement `confirmee`).
- Effet : adresse déplacée dans la table privée ; `lieu` vidé ; réponses « lieu » retirées ; dans le
  premier message du fil (texte écrit par le serveur), l'adresse remplacée par « [adresse communiquée à
  la confirmation] ». `updated_at` des réservations reprises avance (les déclencheurs restent actifs :
  `postgres` n'est pas superutilisateur sur Supabase hébergé).
- Hors de portée : e-mails et notifications déjà envoyés.
- Idempotente ; un `notice` donne le nombre de réservations et d'adresses traitées.
- Retour arrière : la sauvegarde de `pousser-migrations.sh` (données de `public`) ; les adresses sont
  intactes dans `reservations_adresses`, on peut les recopier dans `lieu` si besoin.
- Essai local : 2 réservations reprises (une demande libre, une avec modèle), messages réécrits.

Ordre de mise en production proposé : A et B ensemble (B sans A n'a pas de table), puis site, puis
build. A seule, sans B, laisse les anciennes demandes telles quelles.

## Tests

- `supabase/tests/34_adresse_privee.test.sql` (17) : zone seule dans `lieu`, réponse « lieu » retirée,
  client lit, prestataire non avant confirmation (table, fonction, message), lit après, `lieu`
  restauré, tiers jamais, partage anticipé, build ancienne, série, droits.
- E2E `e2e/demandes.spec.ts` : quartier visible, « communiquée à la confirmation », adresse absente,
  puis visible après « Confirmer ».
- Simulateur iPhone : formulaire (adresse précise, quartier, bascule).

## Reste ouvert

- Écran d'administration : afficher l'adresse (fonction prête, pas encore dans la page).
- Une adresse saisie dans le **message libre** du client n'est pas détectée (le masquage des
  coordonnées ne couvre pas les adresses postales).
