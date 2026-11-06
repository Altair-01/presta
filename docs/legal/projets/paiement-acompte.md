# Projet — paiement de l'acompte en ligne

> **Projet, non applicable et non publié.** Ce document garde les dispositions de la version de
> l'éditrice (Khady Drame, 05/11/2026) sur l'acompte en ligne. Elles décrivent un service qui
> **n'existe pas** au 5 novembre 2026 : aucun agrégateur choisi, aucun contrat signé, aucun
> développement. Elles n'entreront dans les CGU et la politique de confidentialité qu'aux
> conditions de la section 1, par une nouvelle version des textes. Rien ici n'est acquis : les
> rôles, les flux d'argent, les frais et les remboursements suivront le contrat effectivement
> signé avec l'agrégateur et l'avis de l'avocat.

## 1. Conditions d'activation

Toutes doivent être remplies avant d'intégrer ces dispositions aux textes publiés.

| # | Condition | Responsable | État au 05/11/2026 |
|---|---|---|---|
| 1 | Agrégateur choisi (**PayDunya ou PayTech**, agrégateur de Presta Konnect), contrat signé, compte marchand ouvert | Éditrice | Candidats retenus ; choix final, contrat et compte : non |
| 2 | Circuit financier décrit par ce contrat : qui encaisse, sur quel compte, qui reverse au prestataire, quand ; comment la commission est prélevée ; qui supporte les frais ; comment et par qui un remboursement est exécuté | Éditrice, agrégateur | Non connu |
| 3 | Avis de l'avocat sur ce circuit au regard de la réglementation des services de paiement de l'UEMOA (BCEAO), et sur les clauses de la section 2 | Avocat | Non demandé |
| 4 | Commission : **10 % du prix convenu, à la charge du prestataire, qui l'inclut dans ses prix** (décidé) ; mode de prélèvement selon le contrat ; l'écran qui l'affiche au prestataire | Éditrice ; développement | Taux, assiette et charge arrêtés ; prélèvement non arrêté |
| 5 | Règles d'annulation après confirmation (acompte acquis ou rendu, délais, annulation par le prestataire, force majeure) | Éditrice, avocat | Non arrêtées |
| 6 | Développement et tests : paiement, webhook signé, idempotence, montant recalculé côté serveur, remboursement, affichage des frais avant validation | Développement | Non commencé |
| 7 | Politique de confidentialité : agrégateur ajouté aux destinataires (nom, rôle, pays) ; transfert éventuel déclaré à la CDP | Éditrice, avocat | Non |
| 8 | Nouvelle version des textes, annoncée 15 jours avant son entrée en vigueur (CGU, art. 2) | Éditrice | — |

**Décidé** : taux de l'acompte de **40 %** du prix convenu (éditrice, 05/11/2026) ; acompte réservé
aux prestataires dont le NINEA ou le RCCM est vérifié ; **le paiement passe par l'agrégateur de Presta
Konnect, PayDunya ou PayTech** (éditrice, 05/11/2026) ; **commission de la plateforme de 10 %, à la charge du
prestataire, qui l'inclut dans ses prix** (éditrice, 05/11/2026) : le client ne paie aucun
supplément ; elle porte sur le prix convenu. Tout le reste est à établir.

## 2. Dispositions proposées (version de l'éditrice, à reprendre selon le contrat)

Les crochets marquent ce qui dépend du contrat ou de l'avis de l'avocat. Le texte d'origine de
l'éditrice est conservé en note quand il diffère.

### CGU, article 5 — NINEA, RCCM et acompte

> Seul un Prestataire dont le NINEA ou le RCCM a été vérifié peut recevoir un acompte en ligne
> (article 8) ; avec les autres Prestataires, le paiement se règle directement entre le Client et
> le Prestataire, hors de la Plateforme.

### CGU, article 7 — Annulation et acompte

> Lorsqu'un acompte a été payé, le sort de l'acompte en cas d'annulation se règle entre le Client
> et le Prestataire dans la conversation ; à défaut d'accord, le litige est traité selon
> l'article 10. L'acompte remboursé au Client l'est dans les délais de [l'agrégateur et de
> l'opérateur de paiement].

Question pour l'avocat : faut-il des règles d'annulation fixées (condition 5) plutôt que le
renvoi à l'accord des parties ?

### CGU, article 8 — Prix et paiement

> **Acompte en ligne.** Pour les Prestataires dont le NINEA ou le RCCM est vérifié, le Client
> règle en ligne, par Wave ou Orange Money, un acompte de quarante pour cent (40 %) du prix
> convenu. Le solde est réglé directement entre le Client et le Prestataire, selon les modalités
> qu'ils conviennent. Pour les autres Prestataires, le prix est réglé en totalité directement
> entre le Client et le Prestataire, hors de la Plateforme.
>
> **Encaissement et reversement.** L'acompte est payé par l'intermédiaire de [PayDunya ou
> PayTech], agrégateur de paiement de la Plateforme, [qui le reverse au Prestataire selon les
> modalités de son contrat].
>
> **Commission.** La Plateforme perçoit une commission de dix pour cent (10 %) du prix convenu,
> à la charge du Prestataire, qui l'inclut dans les prix qu'il affiche ; aucun supplément n'est
> facturé au Client à ce titre. [Prélevée selon le contrat de l'agrégateur.] Son montant est
> indiqué au Prestataire dans les Services.
>
> **Frais de paiement.** Le paiement de l'acompte peut donner lieu à des frais facturés par
> [l'agrégateur ou l'opérateur de paiement]. Leur montant est indiqué au Client avant qu'il ne
> valide le paiement. [Ces frais ne sont pas perçus par la Plateforme ; en cas de remboursement
> de l'acompte, ils ne sont pas remboursés par la Plateforme, sauf lorsque l'annulation est
> imputable au Prestataire ou à la Plateforme, ou lorsque l'agrégateur les restitue lui-même.]

Version de l'éditrice, différente : « La Plateforme encaisse l'acompte au nom et pour le compte
du Prestataire, en vertu du mandat que celui-ci lui donne en acceptant les présentes, puis le lui
reverse » et « La Plateforme perçoit une commission, à la charge du Prestataire, prélevée sur
l'acompte avant son reversement ». Écartée par sa décision du 05/11/2026 (le paiement passe par
l'agrégateur de Presta Konnect) ; la clause « Frais de paiement » n'était pas dans sa version (proposée le
05/11/2026, à valider).

### CGU, article 10 — Litiges

> L'équipe examine le dossier et rend une décision motivée, qui peut consister à proposer un
> remboursement. [Selon le contrat : la Plateforme ne verse elle-même aucun remboursement ; un
> remboursement proposé est consigné dans le dossier ; lorsqu'il porte sur un acompte, il est
> exécuté par l'agrégateur, dans ses délais ; sinon il se règle entre les parties.]

### Politique de confidentialité

- **2.2**, ligne à ajouter : « Paiement de l'acompte : montant, statut et référence de
  l'opération. Votre numéro ou compte de paiement mobile est saisi auprès de [l'agrégateur], qui
  ne nous transmet que le résultat » — Clients et Prestataires concernés — Paiement d'un acompte.
- **2.4** : « Aucune donnée bancaire conservée : le paiement de l'acompte se fait auprès de
  [l'agrégateur], qui ne nous transmet que le résultat de l'opération. »
- **3**, finalité à ajouter : « [Permettre le paiement de l'acompte auprès de l'agrégateur et en
  suivre le statut] » — Exécution du contrat. (Version de l'éditrice : « Encaisser l'acompte au
  nom du Prestataire et le lui reverser ».)
- **5**, destinataire à ajouter : « [NOM DE L'AGRÉGATEUR] — paiement de l'acompte par Wave ou
  Orange Money [et reversement au prestataire] — [PAYS] ». (Version de l'éditrice : « Wave et
  Orange Money — Sénégal ».)
- **6** : transfert hors du Sénégal si l'agrégateur traite les données ailleurs.
- **7** : pièces comptables, 10 ans (déjà dans la proposition 0.5).
