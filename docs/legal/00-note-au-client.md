# Note d'accompagnement — documents juridiques Presta Konnect

**À l'attention de** : Khady Drame, fondatrice
**Date** : 1er octobre 2026 (version 0.3 : Presta Konnect est une entreprise individuelle ; remplace la 0.2 du 29 septembre)
**Objet** : quatre documents à valider, les informations à fournir et les décisions à prendre

---

## Ce que contient cet envoi

| Document | Rôle | Où il apparaît |
|---|---|---|
| `01-mentions-legales.md` | Identifie l'éditeur et les hébergeurs (obligatoire pour un service en ligne, loi n° 2008-08) | prestakonnect.com/mentions-legales, lien dans l'application |
| `02-conditions-generales-utilisation.md` | Le contrat entre la plateforme et ses utilisateurs, clients et prestataires | prestakonnect.com/conditions, acceptées à l'inscription |
| `03-politique-de-confidentialite.md` | Les données traitées, qui les voit, où elles sont, combien de temps, vos droits (loi n° 2008-12) | prestakonnect.com/confidentialite, exigée par l'App Store et Google Play |
| `04-dossier-cdp.md` | La préparation des formalités auprès de la CDP : registre des traitements, régime, pièces | Document interne, à déposer à la CDP |

**Ces textes sont des projets.** Ils décrivent le fonctionnement réel de la plateforme au
29 septembre 2026 et s'appuient sur le droit sénégalais. Ils doivent être **relus par un
avocat inscrit au barreau du Sénégal** avant publication définitive : certaines références de
textes et le régime CDP applicable sont à confirmer.

## Ce qui a changé depuis le 23 septembre

- **Le site et l'application sont couverts ensemble** (le 23/09, seule l'application l'était).
- **Nouvelles fonctions décrites** : conversations avant réservation avec photos, vidéos et
  PDF, devis, demandes urgentes, annulation d'une demande en attente, signalements, litiges
  avec preuves, suppression du compte depuis l'application.
- **Le dossier de vérification est décrit** (pièce d'identité) : c'est la donnée la plus
  sensible de la plateforme, et probablement celle qui impose une **autorisation** de la CDP
  plutôt qu'une simple déclaration. Depuis le 13/10/2026, elle est **réduite au minimum** :
  plus de photo avec la pièce, pièces effacées dès la décision (30 jours au plus), contrôle
  possible par téléphone ou appel vidéo, NINEA / RCCM visibles de l'équipe seule.
- **Hébergement précisé** : base de données chez Supabase, **à Francfort (Allemagne)** ; site
  chez Vercel, à Francfort ; e-mails par Resend, en Irlande ; notifications par des services
  américains (Expo, Apple, Google).
- **Paiement** : les CGU disent la vérité d'aujourd'hui — aucun paiement ne transite par la
  plateforme — et réservent un article à compléter à l'ouverture du paiement en ligne.

## 1. Informations que vous seule pouvez fournir

- **Votre statut d'entreprise individuelle** : commerçante immatriculée au RCCM, ou
  entreprenant (simple déclaration d'activité). Les textes prévoient les deux ; on gardera le
  bon.
- **Nom commercial** exact (« Presta Konnect » ?).
- **NINEA** et **numéro RCCM** (ou de déclaration d'entreprenant).
- **Adresse de l'établissement** : adresse complète.
- **Téléphone** de contact.
- **Adresse dédiée aux données personnelles** : nous proposons `donnees@prestakonnect.com`
  (à créer chez IONOS, comme contact@).

> **Entreprise individuelle (1er octobre 2026).** Vous exploitez Presta Konnect en votre nom : les
> textes vous désignent comme éditrice, directrice de la publication et responsable des
> données. Une entreprise individuelle n'a pas de personnalité distincte de la vôtre — vous
> répondez personnellement des engagements de la plateforme. À évoquer avec l'avocat
> (assurance responsabilité civile professionnelle, passage éventuel en société plus tard).
> Sur l'App Store, votre compte Apple « Individuel » affichera votre nom comme vendeur : c'est
> le type de compte qui convient à une entreprise individuelle.

## 2. Décisions à prendre

1. **Taux de l'acompte** (30, 40 ou 50 %) et **qui l'encaisse** : directement le prestataire,
   ou la plateforme au nom du prestataire (mandat). Encaisser pour le compte de tiers relève
   de la réglementation des services de paiement de l'UEMOA : à trancher avec l'avocat et
   avec Wave / Orange Money avant d'ouvrir le paiement.
2. **Règles d'annulation après confirmation** : délai au-delà duquel l'acompte reste acquis au
   prestataire, cas de force majeure.
3. **Commission** éventuelle de la plateforme : montant, et qui la paie.
4. **Durées de conservation** (politique, article 7). Nos propositions : pièces de
   vérification supprimées **6 mois** après la décision ; réservations et conversations
   gardées **3 ans** ; notifications **12 mois**. Plus c'est court, plus c'est simple devant
   la CDP.
5. **Préavis** avant une modification des CGU (nous proposons 15 jours) et **délai de mise en
   demeure** avant suspension d'un compte (nous proposons 8 jours).
6. **Mesure d'audience du site** (ajoutée le 6 octobre 2026, prête mais **inactive**) :
   quelles pages sont vues, et à quelle vitesse elles s'affichent, par les outils de Vercel.
   Sans cookie, adresses réduites à leur modèle, rien d'écrit sur l'appareil. L'avocat dit
   sur quel fondement elle repose (politique, 2.5) : si le consentement est nécessaire, il
   faudra un choix explicite des visiteurs avant de l'activer. Elle n'est activée qu'après
   sa réponse.
7. **Clôture des réservations** (6 octobre 2026) : le prestataire déclare la prestation
   terminée, le client a **72 heures** pour la confirmer ou ouvrir un litige ; sans réponse,
   elle est confirmée. Chaque étape est inscrite dans un historique infalsifiable. Le délai se
   règle dans l'administration. L'avocat valide l'acceptation tacite et la valeur de preuve
   (conditions, article 7).

## 3. Formalités CDP

Le détail est dans `04-dossier-cdp.md`. En résumé :

1. **Déclaration** des traitements courants (comptes, fiches, réservations, messages, avis,
   notifications, signalements, litiges).
2. **Demande d'autorisation**, à confirmer avec la CDP, pour la **vérification des
   prestataires** (copies de pièces d'identité) et pour les **transferts hors du Sénégal**.
3. À réunir : statuts, RCCM, NINEA, pièce d'identité du représentant, accords de traitement
   des hébergeurs (nous les téléchargeons), politique de confidentialité validée.

La formalité doit précéder **l'ouverture au public**. La bêta avec des testeurs informés peut
se poursuivre en attendant, mais le dépôt doit partir dès que la section 1 est complète.

## 4. Où en est l'intégration

- Les trois textes publics sont en ligne sur le site en **version projet**, signalée comme
  telle, avec les champs à compléter visibles : il suffira de remplacer les crochets.
- L'application y renvoie depuis le Profil, et l'inscription (application et site) indique
  qu'en créant un compte on accepte les conditions et la politique de confidentialité.
- Restent côté technique, avant l'ouverture au public : les purges automatiques
  correspondant aux durées que vous aurez choisies (dossier CDP, section 7).

## 5. Ordre des opérations

1. Vous complétez la section 1 et tranchez la section 2.
2. L'avocat relit les quatre documents et confirme le régime CDP.
3. Nous mettons à jour les textes en ligne et déposons le dossier à la CDP.
4. Ouverture au public après le récépissé (et l'autorisation, le cas échéant).
