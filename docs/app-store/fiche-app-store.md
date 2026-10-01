# Fiche App Store — Presta Konnect

> Générée avec la page partagée « Fiche App Store ». Build 12, textes juridiques v0.3,
> 1er octobre 2026. Les limites sont celles d’App Store Connect.

## Avant d’envoyer en revue

- **Bloquant — Le catalogue.** En production, les 8 fiches visibles sont des comptes de démonstration. Ni la revue d’Apple (règle 2.1 : une appli complète) ni le public ne doivent voir des prestataires fictifs présentés comme réels. Ajouter de vrais prestataires, puis masquer les fiches de démo au public en gardant un accès pour la revue.
- **Bloquant — La base.** Pousser la migration du blocage (supabase db push) : sans elle, bloquer échoue en production.
- **Bloquant — Le site.** Déployer le site : textes juridiques v0.3 et blocage sur le web. La politique de confidentialité liée depuis l’App Store doit être la v0.3.
- **Bloquant — Les textes juridiques.** Compléter les champs entre crochets : NINEA, RCCM ou déclaration d’entreprenant, adresse de l’établissement, adresse de contact pour les données. Le bandeau « projet » reste affiché tant que l’avocat n’a pas validé.
- **À fournir — Les captures.** iPhone 6,9 pouces, de 3 à 10 par langue, une fois le vrai catalogue en place.
- **À fournir — Les comptes pour la revue.** Un compte client et un compte prestataire de démonstration. Leurs identifiants sont dans presta-cles/comptes-demo.txt ; ils se saisissent directement dans App Store Connect.
- **Recommandé — Le numéro de version.** La build porte 0.1.0 : passer à 1.0.0 pour la sortie publique (une build 13).
- **Recommandé — La sortie.** Choisir « Publier manuellement cette version » : rien ne sort sans feu vert, même après l’acceptation par Apple.

## Textes de la fiche

### Nom de l’app (Name) — français, 14 / 30

```text
Presta Konnect
```

### Nom de l’app (Name) — anglais, 14 / 30

```text
Presta Konnect
```

### Sous-titre (Subtitle) — français, 28 / 30

```text
Les pros vérifiés du Sénégal
```

### Sous-titre (Subtitle) — anglais, 30 / 30

```text
Verified local pros in Senegal
```

### Texte promotionnel (Promotional Text) — français, 151 / 170

```text
Traiteur, photographe, coiffeuse, plombier… Trouvez un prestataire vérifié près de chez vous, voyez ses disponibilités et réservez en quelques minutes.
```

### Texte promotionnel (Promotional Text) — anglais, 125 / 170

```text
Caterer, photographer, hairdresser, plumber… Find a verified provider near you, check their availability and book in minutes.
```

### Description (Description) — français, 1846 / 4000

```text
Presta Konnect vous met en relation avec des prestataires vérifiés de votre région, au Sénégal : événementiel et mariage, photo et vidéo, beauté et bien-être, mode et couture, maison et dépannage, services à domicile, auto et transport, cours et services pros.

TROUVER LE BON PRESTATAIRE
• Plus de 70 métiers, par catégorie et par région
• Des fiches complètes : présentation, prestations et tarifs, photos de réalisations, zones d’intervention
• Les avis laissés par les clients après chaque prestation
• Vos prestataires préférés, gardés en favoris

DES PRESTATAIRES VÉRIFIÉS
Avant d’apparaître dans l’application, chaque prestataire transmet un dossier de vérification (pièce d’identité et justificatifs d’activité), examiné par l’équipe Presta Konnect.

RÉSERVER SIMPLEMENT
• Les disponibilités réelles du prestataire, sur son calendrier
• Une demande de réservation, de devis ou une demande urgente, avec la date, le lieu et vos précisions
• Un devis détaillé, que vous acceptez en un geste
• Le suivi de vos réservations : en attente, confirmées, passées

ÉCHANGER EN CONFIANCE
• Une conversation avec chaque prestataire : messages, photos, vidéos et documents PDF
• Votre numéro et votre adresse e-mail restent privés
• Un contenu déplacé se signale, un utilisateur se bloque, à tout moment
• En cas de problème sur une prestation, un litige examiné par l’équipe

RESTER INFORMÉ
Une notification à chaque étape : nouvelle demande, confirmation, nouveau message. Les demandes, les confirmations et le rappel de la veille arrivent aussi par e-mail.

VOUS ÊTES PRESTATAIRE ?
Créez votre fiche, présentez vos prestations et vos tarifs, tenez votre calendrier, répondez aux demandes et envoyez vos devis depuis votre téléphone.

Le prix se règle directement entre vous et le prestataire. L’application est disponible en français et en anglais.
```

### Description (Description) — anglais, 1616 / 4000

```text
Presta Konnect connects you with verified service providers in your region of Senegal: events and weddings, photo and video, beauty and wellness, fashion and tailoring, home repairs, home services, cars and transport, lessons and professional services.

FIND THE RIGHT PROVIDER
• Over 70 trades, by category and by region
• Complete profiles: introduction, services and prices, photos of past work, areas covered
• Reviews left by customers after each job
• Your favourite providers, saved for later

VERIFIED PROVIDERS
Before appearing in the app, every provider submits a verification file (ID and proof of activity), reviewed by the Presta Konnect team.

BOOK WITH EASE
• The provider’s real availability, on their calendar
• A booking request, a quote request or an urgent request, with the date, the place and your details
• A detailed quote you accept in one tap
• Your bookings at a glance: pending, confirmed, past

TALK WITH CONFIDENCE
• One conversation with each provider: messages, photos, videos and PDF documents
• Your phone number and email address stay private
• Report inappropriate content or block a user at any time
• If something goes wrong with a job, open a dispute reviewed by our team

STAY INFORMED
A notification at every step: new request, confirmation, new message. Requests, confirmations and the day-before reminder also arrive by email.

ARE YOU A PROVIDER?
Create your profile, present your services and prices, manage your calendar, answer requests and send quotes from your phone.

Payment is made directly between you and the provider. The app is available in French and English.
```

### Mots-clés (Keywords) — français, 97 / 100

```text
traiteur,photographe,mariage,coiffeuse,tresse,maquillage,DJ,plombier,électricien,décoration,Dakar
```

### Mots-clés (Keywords) — anglais, 96 / 100

```text
caterer,photographer,wedding,hairdresser,braids,makeup,DJ,plumber,electrician,decor,Dakar,tailor
```

## Adresses et réglages

- **URL d’assistance** (Support URL) : `https://prestakonnect.com/aide` — Page d’aide et contact du site.
- **URL marketing** (Marketing URL) : `https://prestakonnect.com` — Facultative.
- **URL de la politique de confidentialité** (Privacy Policy URL) : `https://prestakonnect.com/confidentialite` — Le site suit la langue du visiteur : la même adresse sert pour le français et l’anglais.
- **Copyright** (Copyright) : `2026 Khady Drame` — Le titulaire des droits : l’entrepreneure individuelle, sans « © ».
- **Langue principale** : Français. Ajouter l’anglais (Royaume-Uni), l’orthographe de l’appli ; le même texte peut servir pour l’anglais (États-Unis).
- **Catégorie principale** : Style de vie (Lifestyle)
- **Catégorie secondaire** : Économie et entreprise (Business)
- **Prix** : Gratuit
- **Appareils** : iPhone seul : seules les captures iPhone 6,9 pouces sont demandées (1320 × 2868 px, portrait).
- **Contenu de tiers** : Oui : photos, fiches et avis publiés par les utilisateurs, sous la licence prévue par les conditions d’utilisation.
- **Chiffrement** : Rien à déclarer : la build le dit déjà (ITSAppUsesNonExemptEncryption = NO).

## Confidentialité de l’app

Données collectées : oui ; liées à l’identité : oui, toutes ; suivi : non ; finalité : fonctionnalité de l’app.

| Catégorie | Type de données | Dans Presta Konnect |
|---|---|---|
| Coordonnées | Nom (Name) | Nom complet, nom d’entreprise |
| Coordonnées | Adresse e-mail (Email Address) | Adresse du compte |
| Coordonnées | Numéro de téléphone (Phone Number) | Facultatif, dans le profil |
| Coordonnées | Adresse physique (Physical Address) | Lieu de la prestation dans une demande ; ville et quartier d’un prestataire |
| Contenu utilisateur | E-mails ou SMS (Emails or Text Messages) | Messages des conversations |
| Contenu utilisateur | Photos ou vidéos (Photos or Videos) | Photos de fiche, pièces jointes, photos du dossier de vérification |
| Contenu utilisateur | Assistance client (Customer Support) | Signalements, litiges, demandes sur ses données |
| Contenu utilisateur | Autre contenu (Other User Content) | Avis, demandes, devis, présentation de la fiche |
| Identifiants | Identifiant utilisateur (User ID) | Identifiant du compte |
| Identifiants | Identifiant de l’appareil (Device ID) | Jeton de notification ; déclaré par prudence |
| Autres données | Autres types de données (Other Data Types) | Pièce d’identité, NINEA ou registre du commerce des prestataires |

Santé, finances, localisation de l’appareil, contacts, historique de navigation ou de recherche, achats, données d’utilisation, diagnostics : non collectés. L’appli n’a ni outil de mesure d’audience, ni rapport de plantage tiers, ni publicité.

## Classification par âge

- Contenus (violence, sexualité, langage grossier, drogues, alcool, horreur, thèmes médicaux…) : **Aucun**
- Jeux d’argent, concours : **Non**
- Messagerie et discussion : **Oui**
- Contenu généré par les utilisateurs : **Oui**
- Accès Web non restreint : **Non : l’appli n’ouvre que les pages de prestakonnect.com**
- Publicité : **Non**
- Contrôle parental, vérification de l’âge : **Non**

## Notes pour la revue (en anglais)

```text
Presta Konnect is a marketplace that connects customers in Senegal with verified local service providers (caterers, photographers, hairdressers, plumbers…). Services are performed in person. The app sells no digital goods and has no in-app payments: customers pay providers directly, outside the app.

ACCOUNTS
Browsing providers does not require an account. Two demo accounts are provided:
• Customer: the account in the sign-in fields above.
• Provider: [PROVIDER EMAIL] / [PROVIDER PASSWORD]

SUGGESTED PATH
1. Home → choose a category and a trade → open a provider.
2. Tap the main button (Book, Request a booking or Request a quote) and send a request, or tap Message.
3. Bookings and Messages tabs: follow the request and the conversation.
Signed in as the provider, the same request appears in the conversation, with Confirm, Decline and Send a quote.

USER-GENERATED CONTENT (GUIDELINE 1.2)
• Terms of Use, accepted when creating an account, forbid abusive or offensive content.
• Report: long-press a message → Report. Provider profiles and reviews have "Report this profile" and "Report this review". Our moderation team reviews every report and can hide content and suspend accounts.
• Block: in a conversation, tap "⋯" (top right) → Block. The blocked person can no longer send messages, quotes or requests. Blocked people are listed in Profile → Settings → Blocked people, where they can be unblocked.

ACCOUNT DELETION
Profile → Settings → Delete my account.

LANGUAGE
The app follows the device language (French or English); Profile → Settings → Language changes it.
```

## Déjà conforme

- **1.2** — Signaler un message, un avis ou une fiche ; bloquer un utilisateur ; modération par l’équipe.
- **5.1.1 (v)** — Suppression du compte dans l’appli : Profil → Réglages → Supprimer mon compte.
- **4.8** — Pas de connexion par Google ou Facebook : « Se connecter avec Apple » n’est pas exigé.
- **3.1.3 (e)** — Pas de paiement dans l’appli ; des services rendus en personne, réglés hors de l’appli.
- **5.1.1** — Textes d’autorisation présents : photos, appareil photo, micro (son des vidéos).
- **5.1.2** — Aucun outil de suivi : pas de demande de suivi (ATT) à afficher.
- **2.5.1** — iPhone seul, déclaré dans la build.
