# Architecture produit — Presta Konnect

*Analyse de l'existant et proposition d'architecture, 25 septembre 2026.*

Ce document répond au brief de refonte globale. Il fait ce que le brief demande
en premier : analyser l'existant, en relever les incohérences, puis proposer une
architecture complète **avant** de toucher un écran. Il se termine par un
découpage en étapes et par les décisions qui ne relèvent pas de la technique.

---

## 1. Ce qui existe

### Le produit, aujourd'hui

Une application mobile (Expo, iOS et Android) de vingt écrans, adossée à
Supabase. La bêta tourne : l'application est installée via TestFlight, un APK
Android est diffusable, huit prestataires de démonstration peuplent la base.

| Domaine | État |
|---|---|
| Catalogue | 8 familles, 72 métiers, 14 régions |
| Recherche | par terme, région, zone, date ; filtres budget, note, disponibilité |
| Prestataire | une fiche : un métier, un tarif « à partir de », des photos, des zones |
| Disponibilités | un modèle hebdomadaire et des exceptions au jour |
| Réservation | **un seul modèle** : la demande, avec réponse attendue sous 48 h |
| Créneau | trois formes : journée, plage horaire, période de plusieurs jours |
| Statuts | en attente, confirmée, refusée, annulée, terminée |
| Échanges | une conversation par réservation : texte, photos, vidéos |
| Avis | après une prestation terminée, publiés avec les seules initiales |
| Notifications | cinq types ; le push est construit mais inerte |
| Paiement | aucun — la colonne d'acompte existe, rien ne la renseigne |
| Web | une page vitrine, pas un produit |
| Administration | un rôle en base, aucun outil ; le badge se pose à la main |

### Ce que la base de données dit du produit

Douze tables. Celles qui portent le métier :

- `prestataires` — une fiche = **un** `category_id`, **un** `a_partir_de_fcfa` ;
- `reservations` — la demande et l'accord confondus dans une même ligne, avec
  des champs génériques : date, lieu, nombre de personnes, message ;
- `messages` — rattachés à une réservation, et à rien d'autre ;
- `disponibilites` et `disponibilites_hebdo` — au jour ou à la plage horaire,
  jamais à la prestation.

---

## 2. Les incohérences

Le brief demande de challenger l'existant. Voici ce qui, dans l'architecture
actuelle, empêche d'aller là où il veut aller. Elles sont classées de la plus
structurante à la plus superficielle.

### 2.1 Il n'existe pas d'entité « prestation »

C'est la racine de presque tout le reste. Aujourd'hui, un prestataire *est* un
métier et *a* un prix. Il ne peut pas proposer une coupe à 5 000 FCFA **et**
des tresses à 25 000 FCFA ; il ne peut pas indiquer qu'un shooting dure deux
heures et un mariage une journée ; il ne peut pas vendre un album en option.

Tout ce que le brief décrit — services, durées, forfaits, options, devis,
modèle de réservation par prestation — suppose une entité qui n'existe pas.
**C'est le premier chantier, et il conditionne tous les autres.**

### 2.2 Un seul formulaire pour tous les métiers

L'écran de demande pose les mêmes questions à tout le monde : créneau, lieu,
nombre de personnes, message. Un plombier se voit demander combien de
personnes seront présentes ; une coiffeuse, dans quelle salle a lieu
l'événement. Ce qui manque au plombier — la nature de la panne, des photos,
l'urgence — n'a nulle part où aller.

### 2.3 On ne peut pas parler avant de réserver

Une conversation n'existe qu'une fois la demande envoyée. Un client qui veut
simplement savoir si une tresseuse fait les nattes collées n'a qu'un choix :
envoyer une fausse demande, ou partir. Le brief veut qu'on puisse « poser des
questions » ; l'architecture l'interdit.

### 2.4 Trois formes de créneau, mais un seul parcours

La base connaît déjà trois formes de temps — journée, plage horaire, période.
C'est l'amorce, implicite, de modèles de réservation différents. Mais
l'expérience les traite toutes de la même façon : une demande, une attente,
une réponse. L'idée est là ; elle n'a jamais été conçue.

### 2.5 Le prix est une promesse vague

« À partir de 75 000 FCFA » ne dit pas si le prix est ferme, s'il dépend du
nombre d'invités, ou s'il ne sera connu qu'après un diagnostic. Pour une
coupe, le prix est fixe ; pour un traiteur, il se calcule ; pour un plombier,
il s'estime après avoir vu la panne. Le modèle ne fait pas la différence.

### 2.6 La disponibilité n'a pas de granularité

Une coupe de trente minutes et un mariage d'une journée partagent le même
calendrier au jour. Une coiffeuse ne peut pas dire qu'elle prend huit
rendez-vous par jour : le système ne sait pas ce qu'est une capacité. La
réservation instantanée, qui suppose des créneaux précis, est impossible en
l'état.

### 2.7 Des statuts qui s'arrêtent trop tôt

Il n'y a ni « devis envoyé », ni « contre-proposition », ni « en cours »
— le plombier qui est chez le client —, ni « modification demandée », ni
« litige ». Et « terminée » est posé automatiquement quand l'heure passe, pas
par le prestataire : une prestation annulée sur place, sans que personne ne le
signale, finira « terminée » et ouvrira un avis.

### 2.8 Une colonne d'acompte sans acompte

`acompte_statut` existe, vaut toujours `non_paye`, et rien ne la change. Un
champ qui suggère une fonctionnalité absente est une dette : il faudra soit
construire le paiement, soit le retirer.

### 2.9 La vérification n'a pas d'outil

Le badge « Vérifié » est la promesse centrale du produit — c'est le titre du
site. Il se pose aujourd'hui à la main, directement en base. Aucun prestataire
ne peut déposer ses justificatifs, aucun administrateur ne peut les examiner.
Le produit promet ce qu'il ne sait pas encore faire à l'échelle.

### 2.10 L'identité de marque est dispersée

L'application affiche « Presta », le produit s'appelle « Presta Konnect », le
logo dit « presta ». Trois noms pour une même chose. À trancher une fois.

### 2.11 Le web n'est pas le produit

Le site actuel présente l'application ; il ne permet rien. Le brief veut une
plateforme web complète. C'est un produit de plus, pas une évolution de la
page existante — voir la section 7.

---

## 3. Le principe d'architecture

Le brief résume l'objectif : *générique dans son architecture, spécialisé dans
l'expérience*. La proposition tient en une idée.

> **Le métier est un modèle, pas une contrainte.**

Chaque métier porte un **gabarit** : le mode de réservation par défaut, les
questions à poser au client, les options courantes, les filtres pertinents. Un
prestataire qui s'inscrit comme photographe part de ce gabarit et l'ajuste. Il
n'a jamais à choisir parmi sept modèles de réservation abstraits ; le métier
choisit pour lui, et il corrige s'il le faut.

C'est ce qui donne l'impression, recherchée par le brief, que chaque
prestataire dispose de son propre système — sans construire soixante-douze
parcours à la main.

La hiérarchie devient :

```
Famille → Métier (gabarit) → Prestation (l'offre concrète d'un prestataire)
        → Demande → Proposition → Réservation → Paiement → Suivi → Avis
```

---

## 4. Les modèles de réservation

### Sept modèles, ou deux axes ?

Le brief en liste sept : instantanée, sur demande, devis, proposition
personnalisée, récurrente, événementielle, urgente. Les construire comme sept
systèmes indépendants serait une erreur. Ils se ramènent à **deux questions**.

**Qui fixe le prix et la date ?** Trois mécaniques :

| Mécanique | Le client… | Le prestataire… | Exemple |
|---|---|---|---|
| **Instantanée** | choisit un créneau libre à prix connu | n'a rien à valider | coupe, cours, lavage |
| **Sur demande** | propose une date, le prix est connu | accepte ou refuse | ménage, maquillage |
| **Sur devis** | décrit son besoin | chiffre et propose | plomberie, traiteur |

La « proposition personnalisée » du brief n'est pas une quatrième mécanique :
c'est un devis que le prestataire émet de lui-même, depuis une conversation.

**Quelle est la forme du temps ?** Cinq formes :

| Forme | Description | Exemple |
|---|---|---|
| **Créneau** | une heure et une durée | coiffure, cours, dépannage |
| **Journée ou période** | un ou plusieurs jours entiers | mariage, shooting, chantier |
| **Récurrence** | un rythme : chaque mardi, deux fois par semaine | ménage, coaching, cours |
| **Urgence** | pas de date : dès que possible | fuite d'eau, panne électrique |
| **Délai** | une date de livraison, pas de rendez-vous | tailleur, traducteur, gâteau |

La cinquième forme, **le délai**, n'est pas dans le brief. Elle est pourtant
nécessaire : un tailleur ou un pâtissier ne reçoit pas le client à une heure
donnée, il livre à une date. Leur imposer un créneau fausserait le calendrier.

Les sept modèles du brief sont des **combinaisons** : l'événementielle, c'est
« sur devis » en « journée » ; l'urgente, c'est « sur devis » en « urgence »,
avec une priorité et une majoration ; la récurrente, c'est « sur demande » en
« récurrence ».

**Trois mécaniques, cinq formes, un seul moteur.**

---

## 5. Les entités

La refonte ajoute quatre entités et en scinde une.

| Entité | Rôle | État |
|---|---|---|
| **Métier** | le gabarit : mécanique et forme par défaut, questions, options, filtres | *étend `categories`* |
| **Prestation** | l'offre concrète : titre, durée, règle de prix, mécanique, questions, photos | **nouvelle** |
| **Option** | un supplément : libellé, prix, durée ajoutée, quantité maximale | **nouvelle** |
| **Demande** | ce que le client envoie : prestation, réponses, options, date, lieu, photos | *issue de `reservations`* |
| **Proposition** | le devis du prestataire : prix détaillé, validité, conditions | **nouvelle** |
| **Réservation** | l'accord conclu : prix final, date, acompte, conditions d'annulation | *issue de `reservations`* |
| **Conversation** | rattachée à un prestataire, et éventuellement à une demande | *découplée de la réservation* |
| **Favori** | un prestataire gardé de côté | **nouvelle** |

Deux changements structurants, qui répondent aux incohérences 2.1 et 2.3.

**La réservation se scinde en trois.** Aujourd'hui une seule ligne porte à la
fois ce que le client demande et ce qui a été conclu. Séparer *demande*,
*proposition* et *réservation* est ce qui rend le devis possible — un devis
peut être refusé, remplacé par un autre, accepté plus tard — sans perdre la
trace de ce qui a été demandé au départ.

**La conversation se détache de la réservation.** Elle s'ouvre entre un client
et un prestataire, avant toute demande. Une demande, une proposition, une
réservation viennent s'y inscrire comme des cartes, dans le fil.

### Les questions posées au client

Chaque prestation décrit les informations qu'elle demande, sous forme d'une
liste de champs typés : texte, nombre, choix, date, lieu, photo. Le gabarit du
métier en fournit une première version, que le prestataire modifie.

| Métier | Champs du gabarit |
|---|---|
| Plombier | type de problème · description · photos · adresse · urgence |
| Photographe | type d'événement · date · durée · lieu · nombre d'invités |
| Traiteur | type d'événement · nombre de personnes · date · lieu · budget |
| Coiffeuse | prestation · longueur des cheveux · à domicile ou au salon |
| Coach | objectif · individuel ou groupe · en ligne ou présentiel · fréquence |

C'est ce qui rend l'écran de demande, et les filtres de recherche, dynamiques.

### La règle de prix

| Règle | Calcul | Exemple |
|---|---|---|
| Fixe | un montant | coupe : 5 000 FCFA |
| À l'unité | montant × quantité | traiteur : 4 500 FCFA par personne |
| À l'heure | montant × durée | photographe : 30 000 FCFA l'heure |
| Fourchette | un minimum et un maximum, affinés après diagnostic | plomberie : 10 000 à 25 000 FCFA |
| Sur devis | pas de prix public | wedding planner |

Le prix affiché au client se compose :

```
base (fixe, unité × quantité, ou heure × durée)
+ options choisies
+ majorations (urgence, déplacement)
= estimation — ou « sur devis »
```

---

## 6. Les statuts

Aujourd'hui, cinq statuts pour un objet unique. Demain, trois objets qui ont
chacun leur cycle.

**La demande** : envoyée → vue → *acceptée*, *refusée*, *proposition reçue* ou
*expirée* (sans réponse passé le délai).

**La proposition** : envoyée → *acceptée*, *refusée*, *expirée* ou
*remplacée* par une nouvelle.

**La réservation** : confirmée → acompte attendu → acompte payé → *en cours* →
*terminée* → avis. Et, depuis presque tout état : *annulée* — par le client ou
par le prestataire, selon les conditions — ou *en litige*.

« Terminée » ne doit plus être posé par l'horloge seule. Le prestataire la
marque, et l'horloge ne sert que de filet : sans signe de sa part quelques
jours après la date, le client est interrogé.

---

## 7. Les permissions

| Action | Visiteur | Client | Prestataire | Administration |
|---|---|---|---|---|
| Parcourir, chercher, lire les fiches et les avis | ✓ | ✓ | ✓ | ✓ |
| Écrire à un prestataire | — | ✓ | — | — |
| Demander, réserver, payer | — | ✓ | — | — |
| Laisser un avis | — | après prestation | — | modère |
| Gérer ses prestations, disponibilités, demandes | — | — | ✓ | — |
| Voir les coordonnées de l'autre partie | — | après confirmation | après confirmation | ✓ |
| Vérifier, suspendre, arbitrer un litige | — | — | — | ✓ |

**Un compte, deux casquettes.** Une coiffeuse doit pouvoir réserver un
plombier sans ouvrir un second compte. Le rôle n'est pas une identité, c'est un
mode ; un prestataire bascule en mode client depuis son profil.

---

## 8. La matrice des métiers

Construite à partir des métiers réellement présents dans le catalogue.

| Métier | Mécanique | Forme du temps | Devis | Options | Portfolio | Lieu | Urgence |
|---|---|---|---|---|---|---|---|
| **Beauté & bien-être** | | | | | | | |
| Coiffeuse, tresseuse | Instantanée | Créneau | — | ✓ | facultatif | salon ou domicile | — |
| Barbier | Instantanée | Créneau | — | ✓ | facultatif | salon | — |
| Maquilleuse | Sur demande | Créneau ou journée | facultatif | ✓ essai | ✓ | lieu du client | — |
| Prothésiste ongulaire | Instantanée | Créneau | — | ✓ | ✓ | salon | — |
| **Photo, vidéo & contenu** | | | | | | | |
| Photographe | Sur devis | Journée | ✓ | ✓ album, vidéo | ✓ | lieu de l'événement | — |
| Vidéaste | Sur devis | Journée | ✓ | ✓ | ✓ | lieu de l'événement | — |
| Studio photo | Instantanée | Créneau | — | ✓ | ✓ | au studio | — |
| Pilote de drone | Sur devis | Journée | ✓ | ✓ | ✓ | lieu, autorisations | — |
| **Événementiel & mariage** | | | | | | | |
| Décorateur | Sur devis | Journée ou période | ✓ | ✓ | ✓ | lieu de l'événement | — |
| Traiteur | Sur devis | Journée | ✓ | ✓ service, vaisselle | ✓ | lieu de l'événement | — |
| Wedding planner | Sur devis | Période | ✓ | ✓ | ✓ | lieu de l'événement | — |
| Pâtissier | Sur demande | Délai | facultatif | ✓ | ✓ | livraison ou retrait | — |
| Fleuriste | Sur demande | Délai | facultatif | ✓ | ✓ | livraison | — |
| **Maison & dépannage** | | | | | | | |
| Plombier, électricien | Sur devis | Créneau ou urgence | ✓ estimation | ✓ | — | domicile, obligatoire | ✓ |
| Maçon, carreleur, peintre | Sur devis | Période | ✓ | ✓ | ✓ | chantier | — |
| **Auto & transport** | | | | | | | |
| Mécanicien | Sur devis | Créneau ou urgence | ✓ | ✓ | — | garage ou domicile | ✓ |
| Lavage auto à domicile | Instantanée | Créneau ou récurrence | — | ✓ | facultatif | domicile | — |
| Chauffeur privé | Sur demande | Créneau ou journée | — | ✓ | — | itinéraire | facultatif |
| **Services à domicile** | | | | | | | |
| Femme de ménage | Sur demande | Créneau ou récurrence | — | ✓ | — | domicile | — |
| Baby-sitter | Sur demande | Créneau ou récurrence | — | — | — | domicile | facultatif |
| Aide aux personnes âgées | Sur demande | Récurrence | — | — | — | domicile | — |
| **Cours, digital & pros** | | | | | | | |
| Cours particuliers, langues | Instantanée | Créneau ou récurrence | — | ✓ pack de séances | — | domicile ou en ligne | — |
| Coach, formateur | Instantanée | Créneau ou récurrence | — | ✓ | facultatif | présentiel ou en ligne | — |
| Développeur web | Sur devis | Délai | ✓ | ✓ | ✓ | en ligne | — |
| Traducteur | Sur devis | Délai | ✓ | ✓ urgence | — | en ligne | facultatif |
| **Mode & couture** | | | | | | | |
| Tailleur, couturière | Sur devis | Délai et essayages | ✓ | ✓ | ✓ | atelier | — |
| Retoucheuse | Sur demande | Délai | facultatif | ✓ | — | atelier | facultatif |

Deux constats qui justifient l'architecture. **Aucune colonne n'est vraie pour
tous les métiers** — ce qui confirme qu'aucun écran unique ne peut les servir.
Et pourtant, **toutes les lignes se décrivent avec les mêmes huit colonnes**
— ce qui confirme qu'un moteur unique, paramétré par métier, suffit.

---

## 9. Les parcours

Pour chacun : les étapes, là où le parcours bifurque, et ce qui se passe quand
ça tourne mal. Le brief a raison d'insister : les chemins heureux ne suffisent
pas.

### 9.1 Client, de la découverte à l'avis

Accueil → recherche (quoi, où, quand) → résultats → fiche → prestation →
demande ou réservation → suivi → échange → prestation → avis.

La fiche est une page de conversion : l'action principale change avec la
mécanique — *Réserver*, *Demander une date*, *Demander un devis*.

**Quand ça tourne mal** : aucun résultat dans la région — proposer d'élargir à
tout le pays ; prestataire devenu indisponible entre la recherche et la
demande — le dire avant l'envoi, pas après.

### 9.2 Client, première réservation

Le compte se crée **au moment d'envoyer**, pas à l'ouverture. Tout ce qui
précède — chercher, comparer, lire les avis — reste ouvert au visiteur.
Exiger un compte avant de montrer quoi que ce soit fait partir les gens.

Recherche → fiche → demande remplie → *création du compte*, la demande
conservée → envoi → confirmation.

**Quand ça tourne mal** : l'inscription échoue — la demande n'est pas perdue,
elle est rejouée une fois le compte créé.

### 9.3 Réservation instantanée — coiffure

Prestation → options → créneau libre → récapitulatif avec prix → réservation
→ confirmation immédiate.

Suppose une disponibilité **à capacité** : des créneaux découpés selon la
durée de la prestation, et un créneau pris disparaît pour les autres.

**Quand ça tourne mal** : deux clients visent le même créneau — le second est
informé au moment de valider, pas après.

### 9.4 Demande de devis — plombier

Type de problème → description → photos → adresse → urgence → envoi →
estimation du prestataire → acceptation → intervention → terminé.

**Quand ça tourne mal** : aucune estimation dans le délai — la demande est
signalée et le client peut la rediriger vers un autre prestataire sans tout
ressaisir.

### 9.5 Intervention urgente — plombier, électricien

Un bouton « C'est urgent » sur la recherche, qui ne montre que les
prestataires ayant activé l'urgence et disponibles maintenant. Demande
envoyée à plusieurs en même temps ; le premier qui accepte l'emporte.

**Quand ça tourne mal** : personne n'accepte en quinze minutes — le client le
sait, et voit les prestataires disponibles plus tard dans la journée.

### 9.6 Réservation événementielle — mariage

Type d'événement → date → lieu → nombre d'invités → budget → demandes de devis
→ comparaison des propositions → acceptation → acompte → suivi jusqu'au jour J.

Un mariage mobilise souvent plusieurs prestataires : traiteur, décoration,
photographe. **Les réunir dans un même projet est une tentation à différer** :
c'est un produit en soi. Pour commencer, chaque prestataire reste une demande
séparée.

### 9.7 Réservation récurrente — ménage

Prestation → rythme (chaque mardi, deux fois par semaine) → date de début →
demande → acceptation → une réservation par occurrence, générée à l'avance.

**Quand ça tourne mal** : une occurrence tombe un jour férié ou d'absence du
prestataire — elle est signalée seule, sans casser la série.

### 9.8 Nouveau prestataire

Compte → choix du métier, qui charge le gabarit → informations de l'entreprise
→ **justificatifs** → prestations, à partir du gabarit → disponibilités →
zones → photos → aperçu de la fiche → soumission → vérification →
publication.

Le prestataire peut tout préparer avant d'être vérifié ; seule la
**publication** attend le badge.

### 9.9 Prestataire au quotidien

Tableau de bord → demandes à traiter, avec leur délai restant → réservations
du jour → calendrier → messages → revenus.

Le tableau de bord suit la mécanique du métier : une coiffeuse voit d'abord sa
journée de rendez-vous ; un photographe, ses devis en cours ; un plombier, ses
urgences.

---

## 10. Mobile et web

Le brief veut deux portes d'entrée vers un même produit. D'accord sur le
principe ; deux précisions sur les moyens.

**Le site actuel ne peut pas devenir la plateforme.** C'est une page statique.
Une marketplace web, avec recherche, comptes, messagerie et espaces
connectés, demande une vraie application : Next.js, dans `apps/web`, qui
existe déjà dans le dépôt et avait été reporté.

**On partage la logique, pas les composants d'interface.** Le mobile et le web
partagent la base, les schémas de validation, les types, les jetons de design,
la nomenclature et les statuts. Ils ne partagent pas leurs composants : ceux
du mobile sont faits pour React Native, ceux du web pour le navigateur. Les
forcer à n'en faire qu'un produit un web qui ressemble à une application, ce
que le brief refuse explicitement.

Pour la même raison, le **Liquid Glass** reste où il sert déjà : la navigation
— barre d'onglets, feuilles glissantes —, pas le contenu.

**Le web commence par la partie publique.** La recherche et les fiches, sans
compte, sont ce qui amène des visiteurs par les moteurs de recherche ; c'est
là que le web apporte quelque chose que l'application ne peut pas. Les espaces
connectés viennent ensuite.

---

## 11. Ce qui ne relève pas de la technique

Plusieurs points du brief attendent des décisions que le code ne peut pas
prendre. Tant qu'elles ne sont pas prises, les écrans correspondants ne
peuvent pas être conçus honnêtement.

1. **Le paiement.** Taux d'acompte, qui l'encaisse, à quel moment il est
   reversé. Et surtout **par quel moyen** : au Sénégal, c'est Wave et Orange
   Money, pas la carte bancaire. L'architecture doit être pensée pour eux dès
   le départ.
2. **La commission.** Si la plateforme se rémunère sur les réservations,
   ouvrir la conversation avant réservation (2.3) ouvre aussi la porte aux
   échanges de numéros pour contourner la plateforme. Ça ne remet pas en
   cause l'idée, mais ça commande des garde-fous — et le modèle économique
   décide lesquels.
3. **Les conditions d'annulation.** Délai, pénalité, remboursement de
   l'acompte. Le brief veut qu'on puisse annuler « selon les conditions » : il
   faut les écrire.
4. **La vérification.** Quels justificatifs, qui les examine, sous quel délai.
   C'est la promesse du produit ; elle ne peut pas rester manuelle.
5. **Le nom.** Presta, Presta Konnect ou presta.

---

## 12. Le découpage

La refonte décrite ici représente plusieurs mois de travail. La bêta est
prévue fin octobre. Voici un ordre qui respecte les dépendances et ne met pas
la bêta en péril.

| Étape | Contenu | Pourquoi à ce moment |
|---|---|---|
| **0 — Bêta** | le produit actuel, tel quel ; outil de vérification minimal | la bêta dira quels métiers réservent, lesquels demandent un devis, lesquels abandonnent |
| **1 — Fondations** | prestations, gabarits de métier, demande dynamique, devis, conversation avant réservation | tout le reste en dépend |
| **2 — Réservation instantanée** | disponibilité à capacité, créneaux, récurrence | suppose les prestations et leurs durées |
| **3 — Paiement** | acompte via Wave et Orange Money | suppose les décisions de la section 11 |
| **4 — Web public** | recherche et fiches, sans compte | apporte des visiteurs ; ne dépend pas du paiement |
| **5 — Espaces connectés** | client et prestataire sur le web, tableaux de bord, statistiques, favoris | suppose les étapes 1 à 3 |
| **6 — Administration** | vérification, modération, litiges | *à avancer : voir ci-dessous* |

**L'outil de vérification ne peut pas attendre l'étape 6.** Sans lui, on ne
peut pas accueillir de vrais prestataires, bêta comprise : chaque badge
continuerait de se poser à la main en base. Une version minimale — dépôt des
justificatifs, écran d'examen — a sa place dès l'étape 0.

Concevoir les sept modèles de réservation avant que quiconque ait réservé quoi
que ce soit, c'est prendre le risque de construire les mauvais. **La bêta est
la meilleure étude utilisateur qu'on puisse s'offrir** : elle vient avant la
refonte, pas à sa place.
