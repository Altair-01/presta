# Note d'accompagnement — documents juridiques Presta Konnect

**À l'attention de** : Khady Drame, fondatrice
**Date** : 23 septembre 2026
**Objet** : trois projets de documents à valider, et les décisions qu'ils supposent

---

## Ce que contient cet envoi

| Document | Rôle | Où il apparaît |
|---|---|---|
| `01-mentions-legales.md` | Identifie l'éditeur de l'application — obligatoire pour le commerce électronique (loi n° 2008-08) | Profil › Réglages › Mentions légales, et fiches des stores |
| `02-conditions-generales-utilisation.md` | Le contrat entre la plateforme et ses utilisateurs (clients et prestataires) | Acceptation à la création du compte |
| `03-politique-de-confidentialite.md` | Le traitement des données personnelles, au sens de la loi n° 2008-12 et des exigences de la CDP | Lien obligatoire sur les fiches App Store et Google Play |

**Ces textes sont des projets.** Ils ont été rédigés à partir du fonctionnement réel de
l'application et du cadre sénégalais applicable. Ils doivent être **relus et validés par un
avocat inscrit au barreau de Dakar** avant toute mise en ligne : la rédaction d'actes
juridiques est réservée aux professionnels du droit, et certaines références d'articles
doivent être vérifiées dans leur version en vigueur.

---

## 1. Informations que vous seule pouvez fournir

Chaque champ entre crochets doit être complété. Sans eux, les documents ne sont pas
publiables :

- **Forme juridique et dénomination sociale** exactes (SARL, SUARL, SAS…).
- **NINEA** et **numéro du registre du commerce (RCCM)**.
- **Siège social** : adresse complète à Dakar.
- **Représentant légal** : nom et qualité (gérante, présidente…).
- **Capital social**, s'il doit figurer sur les mentions légales.
- **Adresse électronique de contact** pour les utilisateurs, et **numéro de téléphone**.
- **Adresse dédiée aux données personnelles** (par exemple `donnees@prestakonnect.sn`),
  qui sera l'interlocuteur des demandes d'accès et de suppression.

---

## 2. Décisions à prendre avant validation

Ces points changent le contenu des documents ; ils ne peuvent pas être tranchés à votre place.

1. **Taux de l'acompte** : 30, 40 ou 50 %. Il figure à l'article 7 des CGU et conditionne
   aussi le développement du paiement, aujourd'hui à l'arrêt faute de cette décision.
2. **Qui encaisse l'acompte.** Le texte actuel prévoit que la plateforme le conserve puis le
   reverse au prestataire après la prestation. **C'est le point le plus sensible de tout
   l'envoi** : conserver des fonds appartenant à des tiers relève de la réglementation
   bancaire de l'UEMOA, et une plateforme qui n'est ni banque ni établissement de monnaie
   électronique ne peut le faire librement. Trois montages possibles, à arbitrer avec
   l'avocat et avec Wave / Orange Money :
   - le paiement va **directement au prestataire**, la plateforme ne prélevant qu'une
     commission — le plus simple juridiquement ;
   - la plateforme encaisse **au nom et pour le compte** du prestataire, sous mandat écrit
     inséré aux conditions prestataires ;
   - la plateforme devient **agent** d'un établissement agréé, ce qui suppose une démarche
     longue.
3. **Politique d'annulation et de remboursement** : délai au-delà duquel l'acompte reste
   acquis au prestataire, et cas de force majeure. L'article 8 propose une règle ; elle doit
   être la vôtre.
4. **Commission de la plateforme** : montant, et qui la supporte. À ce jour l'application n'en
   prélève aucune ; l'article 7 la mentionne comme facultative.
5. **Durées de conservation des données** (article 6 de la politique de confidentialité). Les
   durées proposées sont des ordres de grandeur usuels ; les obligations comptables
   sénégalaises imposent dix ans pour les pièces comptables, à confirmer avec votre
   expert-comptable.
6. **Âge minimum** : le texte retient 18 ans. Autoriser les mineurs imposerait un
   consentement parental et des garanties supplémentaires.

---

## 3. Formalités obligatoires auprès de la CDP

La loi n° 2008-12 du 25 janvier 2008 soumet tout traitement de données personnelles à une
**formalité préalable** auprès de la Commission de protection des données personnelles.
Ce n'est pas une option : la formalité doit être accomplie **avant** la mise en service, donc
avant la bêta si celle-ci accueille de vrais utilisateurs.

Trois démarches à prévoir :

1. **Déclaration du traitement** « gestion des utilisateurs et des réservations d'une place de
   marché de services ». À déposer auprès de la CDP, qui délivre un récépissé.
2. **Autorisation de transfert hors du Sénégal.** C'est le point technique qui vous concerne
   directement : nos données sont hébergées chez **Supabase**, dont les serveurs ne sont pas
   au Sénégal. La loi encadre les transferts vers des pays tiers ; ils supposent une
   autorisation de la CDP, appuyée sur des garanties contractuelles avec l'hébergeur.
   À préparer : la localisation exacte de la région d'hébergement, et le contrat de
   sous-traitance de Supabase.
3. **Désignation d'un correspondant** à la protection des données, si la CDP le demande au vu
   du volume traité. À défaut, une personne clairement identifiée en interne.

Le délai d'instruction de la CDP n'est pas immédiat : **engager la démarche maintenant**, pas
à la veille de l'ouverture.

---

## 4. Ce que les stores exigeront

- **Une adresse web publique** pour la politique de confidentialité, accessible sans compte.
  Un fichier envoyé par message ne suffit pas : il faudra une page en ligne (le site
  institutionnel, ou une page dédiée).
- **La suppression du compte depuis l'application**, exigée par Apple pour toute application
  qui permet d'en créer un. Aujourd'hui l'écran Réglages renvoie vers un e-mail à l'équipe :
  cela ne passera pas la revue. Le développement est prévu.
- **Le formulaire de confidentialité** d'App Store Connect et de Google Play, à remplir en
  cohérence avec la politique validée.

---

## 5. Ce qui reste à faire, dans l'ordre

1. Vous complétez les informations de la section 1 et tranchez la section 2.
2. L'avocat relit les trois documents et arbitre le montage d'encaissement.
3. Nous engageons les formalités CDP (section 3).
4. Nous intégrons les textes validés dans l'application et sur une page publique.
5. Nous développons la suppression de compte dans l'application.
