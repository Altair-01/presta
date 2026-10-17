# Presta Konnect — refonte visuelle « Light Liquid Glass »

Brief pour Claude Design. Version du 07/10/2026.

## 0. Contexte à lire avant de dessiner

Presta Konnect est une place de marché sénégalaise : des particuliers trouvent et réservent des
prestataires **vérifiés par l'équipe** dans les 14 régions du Sénégal (événementiel, photo,
beauté, mode, maison et dépannage, services à domicile, auto, cours et services pros). Une
application mobile (iPhone, Android) et un site web (prestakonnect.com) partagent les mêmes
fonctions. Langues : français et anglais. Prix en FCFA.

Le design actuel (« refonte 2026 ») est **sombre** : fond indigo nuit, texte crème, accent
rose-framboise, laiton pour la confiance. Le nouveau design doit s'en distinguer nettement : ce
sera une **nouvelle version visuelle**, pas un changement de palette.

### La couleur de marque à conserver

L'accent actuel de l'interface est le suivant. C'est lui, la « couleur mauve » de la marque.
Partez de ces valeurs, ne les remplacez pas par un autre violet.

| Rôle actuel | Valeur |
|---|---|
| CTA sur fond sombre | `#DE4F77` |
| CTA sur fond clair (lisible avec un libellé blanc) | `#C84268` |
| CTA pressé (clair) | `#A83454` |
| Indigo de marque (texte principal en clair) | `#0D1133` |
| Laiton (badge « vérifié », tarifs) | `#C9A04B`, texte `#8A6B1F` sur fond clair |

Le laiton porte aujourd'hui la confiance (badge vérifié, prix). Dites si vous le gardez dans la
nouvelle direction, et pourquoi ; ne le supprimez pas sans le remplacer par un signe de
confiance aussi clair.

Si vous estimez que la teinte de marque doit glisser vers un mauve plus franc pour la
direction claire, proposez-le comme **variante à valider**, à côté d'une version qui garde
exactement `#C84268`.

## 1. Ce qui ne change pas

- **Les fonctionnalités et les parcours métier.** Le travail porte sur la direction
  artistique, l'UX/UI, les composants, les surfaces et la hiérarchie. N'ajoutez aucune
  fonction : pas d'offres promotionnelles, pas de programme de fidélité, pas de géolocalisation.
  L'application ne demande pas la position de la personne. Elle ne suggère pas non plus de
  prestataires « près de vous » : la personne choisit une région ou tout le pays.
- **Ce qui n'existe pas encore ne s'invente pas en données.** Le paiement de l'acompte (Wave,
  Orange Money) n'est pas encore en place : dessinez ses écrans et ses états (en attente,
  réussi, échoué), marqués « à venir ». L'espace prestataire n'a pas de revenus réels à
  afficher : dessinez la place de ce module avec un état vide honnête, sans chiffres fictifs
  présentés comme réels.
- **Les règles d'accessibilité existantes** (section 13), qui sont des exigences, pas des
  souhaits.

## 2. Direction artistique

Une interface **Light Liquid Glass** : lumineuse, premium mais accessible, moderne, élégante,
très propre, avec beaucoup d'espace, douce et chaleureuse. Inspirée des interfaces mobiles
haut de gamme (iOS 26 notamment), **sans** ressembler à un tableau de bord SaaS.

- **Fond clair**, jamais blanc pur uniforme. Explorez : blanc cassé, ivoire très léger, gris
  très clair chaud, lavande à peine perceptible, légères variations de surface. Un halo radial
  de la couleur de marque, extrêmement diffus, peut donner de la profondeur. Ordre des couches :
  fond clair → halo très diffus → surface blanche translucide → carte → contenu.
- **La couleur de marque reste un accent fort, pas une teinte de fond.** Elle apparaît dans :
  - les CTA et les éléments actifs ;
  - les icônes importantes, les badges, les indicateurs ;
  - quelques dégradés très légers et certains éléments de verre.

  Le reste de l'interface est clair et neutre.
- **Le verre est subtil**, avec :
  - une translucidité légère et un flou discret ;
  - des bordures semi-transparentes, des ombres extrêmement douces ;
  - des reflets à peine visibles.

  Il est réservé à ce qui flotte : barre d'onglets, en-têtes au défilement, contrôles
  flottants, feuilles du bas, menus. **Le contenu reste sur des surfaces opaques ou presque**,
  pour rester lisible.
- **À éviter :**
  - du verre partout, des cartes transparentes difficiles à lire ;
  - les halos lumineux, les néons, l'aspect plastique ;
  - les dégradés agressifs, une interface entièrement colorée ;
  - le futurisme gratuit.

  Le résultat doit rester professionnel et crédible pour un service où l'on confie son mariage
  ou sa maison.

## 3. Palette à construire

À partir de l'accent de marque (section 0), en rôles sémantiques, pour le clair :

- **Marque :**
  - primaire (`#C84268` ou la variante validée) ;
  - primaire foncé, pour l'état pressé et le texte sur fond pâle ;
  - primaire pâle, pour les fonds de bulles, de puces actives et les halos.
- **Fond et surfaces :**
  - fond : blanc cassé ou ivoire ;
  - surface : blanc légèrement translucide ;
  - surface secondaire : gris très clair légèrement teinté par la marque.
- **Texte :** principal presque noir (l'indigo `#0D1133` convient), secondaire gris moyen,
  tertiaire gris ; chacun au moins 4,5:1 sur toutes les surfaces où il apparaît.
- **Bordures et séparateurs :** gris très clair, ou marque très transparente.
- **États :** succès vert doux, avertissement orange doux, erreur rouge doux, information.
  Chacun a sa version « fond, bordure, texte », pour les pastilles de statut.
- **Statuts de réservation :** en attente, confirmée, refusée, annulée, terminée.
- **États d'une journée de calendrier :** passée, libre, complète, fermée, choisie.

Donnez les valeurs hexadécimales et les rapports de contraste.

Le design actuel est sombre uniquement. Dites si la nouvelle direction est **claire
uniquement** ou si un mode sombre cohérent est prévu : dans ce cas, montrez-le au moins pour
deux écrans.

## 4. Typographie

Gardez la police système : SF Pro sur iOS, Inter sur Android et sur le web. Pas de police de
marque dans l'interface. Échelle actuelle en onze rôles, à garder ou ajuster :

| Rôle | Taille / interligne / graisse |
|---|---|
| Large Title | 34 / 41 / 700 |
| Title 1 | 28 / 34 / 700 |
| Title 2 | 22 / 28 / 600 |
| Title 3 | 20 / 25 / 600 |
| Headline | 17 / 22 / 600 |
| Body | 17 / 24 / 400 |
| Callout | 16 / 21 / 400 |
| Subheadline | 15 / 20 / 400 |
| Footnote | 13 / 18 / 400 |
| Caption 1 | 12 / 16 / 500 |
| Caption 2 | 11 / 13 / 500 |

Règles : rien sous Caption 2 (11 pt) ; chiffres tabulaires pour les montants et les dates ;
les montants en FCFA ne descendent pas sous Headline. Hiérarchie claire plutôt que tailles
excessives.

## 5. Les écrans à dessiner (mobile d'abord)

Les noms et le contenu ci-dessous sont ceux de l'application réelle.

### Navigation

Une barre d'onglets en verre clair, qui flotte au-dessus du contenu, avec quatre onglets :
**Découvrir, Réservations, Messages, Profil**.
- L'onglet actif est dans la couleur de marque, les autres en gris.
- L'indicateur actif est discret.
- Les écrans profonds s'empilent et masquent la barre.
- Messages porte un compteur de non-lus.

La recherche est le cœur de Découvrir, sans onglet à part. Sur le web : navigation en haut
(recherche, connexion), pas une barre d'onglets agrandie.

### Découvrir (accueil)

Elle doit respirer : elle sort d'une simplification, et le retour était « trop chargée ».

1. « Bonjour, [prénom] » si la personne est connectée. Sans compte, une accroche courte : le
   catalogue se parcourt sans compte.
2. La **barre de recherche**, élément central. Trois questions :
   - quoi : métier, famille ou nom ;
   - où : quartier, ville ou zone ;
   - quand : une date, optionnelle.

   Elle porte aussi une pastille qui change de région ou couvre tout le pays, et un accès aux
   filtres (budget maximum, note minimale, disponibles seulement).
3. **Catégories** : 8 familles de métiers, avec pictogramme, sous forme de puces ou de tuiles.
4. **Prestataires populaires** : les cartes prestataires.
5. Rien d'autre. Pas de bloc d'offres : la fonction n'existe pas.

### Carte prestataire

Elle est premium et très hiérarchisée. Elle contient :
- la photo de couverture **entière**, jamais recadrée : aujourd'hui, la photo est posée sur un
  fond flouté tiré d'elle-même, et ce principe est à garder ;
- le badge « vérifié » ;
- le nom de l'entreprise, le métier, le quartier et la ville ;
- la note, avec le nombre d'avis, ou « Nouveau » sans avis ;
- le tarif « dès X FCFA » ;
- la disponibilité du jour choisi : libre, complet ou fermé ;
- une action : voir la fiche, et « Réserver » sur l'accueil.

### Fiche prestataire

Elle présente, dans cet ordre de hiérarchie :
1. La galerie de photos : une visionneuse plein écran au toucher, photos jamais recadrées.
2. Le nom, le métier et la localisation, avec le badge « Profil vérifié par l'équipe ».
3. La note et le nombre d'avis.
4. Les **prochaines dates** : les 14 jours à venir, chacun libre, complet ou fermé, écrit en
   mot autant qu'en couleur. Toucher un jour libre ouvre la demande sur cette date.
5. Les prestations, avec leur prix, ou « sur devis » et leurs options.
6. La présentation, les réalisations (portfolio) et les avis.
7. Un CTA principal **« Demander un devis »** ou **« Réserver »**, selon la prestation. Il
   reste visible, par exemple dans une barre basse flottante, et est porté par la couleur de
   marque sans agressivité.
8. Les actions secondaires : écrire, ajouter aux favoris, signaler la fiche.

### Réservation

Le parcours réel, à rendre clair et rassurant, avec un indicateur de progression. Les étapes
terminées sont dans la couleur de marque.

1. **Prestation** : son titre, ses options, la quantité s'il y en a une.
2. **Créneau**, sous l'une de trois formes :
   - journée entière ;
   - horaire : date, heure de début, durée, sans passer minuit ;
   - période sur plusieurs jours.

   Composants : calendrier mensuel, créneaux horaires en puces. Seuls les jours ouverts sont
   sélectionnables.
3. **Détails** : le lieu, le nombre de personnes, les questions propres au métier, le message
   au prestataire. Chaque champ est marqué **obligatoire** (pastille) ou **facultatif** (mot) :
   ne perdez pas ce marquage.
4. **Récapitulatif et prix** : une estimation, ou « sur devis ».
5. **Acompte** (à venir) : Wave ou Orange Money, avec les états en attente, réussi et échoué.
6. **Confirmation** : demande envoyée, ou réservation confirmée d'office dans le cas d'une
   réservation directe. Le prestataire a 48 h pour répondre.

### Réservations (onglet)

- **La liste :** à venir, en attente, passées. Chaque statut est montré par une pastille
  (forme, mot et couleur).
- **La fin d'une prestation :**
  - le prestataire la déclare terminée ;
  - le client la confirme ou signale un problème, sous 72 h ;
  - dans la liste, une ligne d'état et une action « Confirmer la prestation ».
- **Une demande en attente** peut être annulée par le client.

### Messages

- **Organisation :** un fil par réservation, et le fil s'ouvre sur un récapitulatif de la
  demande (créneau, lieu, message).
- **Bulles :**
  - les siennes dans la couleur de marque ou une variante, celles de l'autre sur une surface
    claire ;
  - contraste excellent dans les deux cas.
- **Ce qu'un fil contient aussi :**
  - photos, vidéos et PDF en pièces jointes ;
  - un devis (carte avec montant, accepter ou refuser) ;
  - les accusés de lecture.
- **États du fil :**
  - lecture seule quand la réservation est refusée, annulée ou terminée ;
  - personne bloquée : en-tête « ⋯ ».
- **Barre d'action de la fin de prestation :**
  - côté prestataire, « Déclarer terminée » ;
  - côté client, « Confirmer la prestation » ou « Signaler un problème ».

### Espace prestataire

Il ne s'agit pas de recopier l'espace client : son organisation doit être plus fonctionnelle.
Il contient :
- **les demandes reçues** en tête, avec confirmer et refuser ;
- **l'agenda** : le planning de la semaine plus des exceptions datées ;
- **les réservations** et **les messages** ;
- **les prestations**, avec leurs tarifs et options ;
- **la fiche**, avec ses photos (la première est la couverture) ;
- **la vérification**, avec pièce d'identité et NINEA en PDF, et son statut ;
- **les revenus**, en état vide honnête (voir section 1).

### Profil et réglages

Il regroupe :
- les favoris, les litiges et les notifications ;
- les réglages : notifications, langue, appareils connectés, personnes bloquées ;
- l'aide et les textes juridiques ;
- la déconnexion.

Pour l'équipe, une section « Équipe » donne accès au second facteur et aux dossiers à examiner.

### Authentification

Connexion, inscription (choix « Je réserve » ou « Je suis prestataire »), mot de passe oublié,
introduction en trois écrans vue une seule fois. Une vérification anti-robot (Cloudflare
Turnstile) peut afficher une case à cocher : prévoyez sa place.

## 6. Recherche

- **La barre :** blanche ou translucide, très arrondie, petite icône, filtre intégré,
  suggestions de métiers pendant la frappe.
- **Les filtres :** en puces (« Tous », « Coiffure », « Photographie »…) ; la puce choisie est
  dans la couleur de marque **et** porte une coche, pas la couleur seule.
- **Les résultats :** disponibles en tête, puis les mieux notés ; un compteur « N vérifiés ».
- **Aucun résultat :** un état « Aucun résultat » qui propose d'élargir la recherche.

## 7. Web et ordinateur

- **Pas un mobile agrandi :** utilisez des grilles, des panneaux, des surfaces flottantes, des
  modales et des tiroirs.
- **Navigation :** en haut pour le site ; latérale pour l'espace d'administration de l'équipe,
  à décliner dans le même langage mais plus dense (tableaux, filtres, journal).
- **Une seule identité** sur téléphone, tablette et ordinateur.
- **iPad :** l'application tourne en mode iPhone ; aucun format iPad n'est à dessiner.

## 8. Design system (livrable)

- **Fondations, en jetons sémantiques :** couleurs (clair, et sombre si retenu), typographie,
  espacements, rayons, ombres, verre (flou, opacité, bordure, reflet). Un écran référence un
  usage, jamais une teinte.
- **Composants, avec leurs états** (repos, survol, pressé, focus, désactivé, erreur) :
  - actions et saisie : boutons (principal, secondaire, discret, destructif), champs (avec
    « obligatoire » et « facultatif »), recherche, liste déroulante ;
  - présentation : cartes, carte prestataire, puces, badges (vérifié, statuts), onglets,
    note, avatar ;
  - navigation et superpositions : en-têtes, barre d'onglets, boîtes de dialogue, feuilles du
    bas, menus ;
  - calendrier, créneaux horaires ;
  - messages : bulles, pièces jointes, carte de devis ;
  - retours : notifications, toasts, squelettes de chargement, états vides, erreurs.

## 9. États système à dessiner

Le design doit couvrir :
- **Chargement et contenu :** chargement, squelette, vide, aucun résultat.
- **Problèmes :** erreur, hors ligne (un bandeau existe déjà), accès refusé.
- **Autorisations :** notifications, appareil photo, photothèque. Pas de localisation : voir
  section 1.
- **Paiement** (à venir) : en attente, réussi, échoué.
- **Réservation :** en attente, confirmée, refusée, annulée, prestation déclarée terminée,
  confirmée, litige en cours.

## 10. Contraintes mobiles

Ne pas casser :
- **les marges de sécurité :** encoche, barre du bas, clavier ouvert ;
- **les écrans :** petits écrans (iPhone SE), grands Android ;
- **les éléments du système :** feuilles du bas, défilements horizontaux au doigt ;
- **les performances :** le flou du verre coûte cher sur les Android modestes du marché
  sénégalais. Prévoyez un repli opaque, qui sert aussi quand « Réduire la transparence » est
  activé, et dites où le flou est indispensable.

## 11. Méthode demandée

1. Proposez **trois variations** de la direction Light Liquid Glass. Montrez chacune sur les
   mêmes écrans : Découvrir, carte prestataire, fiche, une étape de réservation et un fil de
   messages.
2. Comparez-les sur huit critères :
   - élégance, lisibilité, modernité ;
   - conversion (CTA « Réserver » ou « Demander un devis ») ;
   - accessibilité, performance mobile ;
   - cohérence entre client et prestataire ;
   - identité de marque.

   Recommandez-en une, en disant pourquoi.
3. Développez ensuite la variation choisie sur l'ensemble des écrans de la section 5 et le
   design system.

## 12. Une règle actuelle à réexaminer

Aujourd'hui, un seul élément de la couleur de marque par écran : le CTA ou l'onglet actif,
jamais les deux. La nouvelle direction donne plus de place à la marque (icônes, badges,
indicateurs) : proposez une règle de retenue équivalente, explicite, pour que la couleur reste
un signal et ne devienne pas un décor.

## 13. Accessibilité (exigences)

- Contraste d'au moins 4,5:1 pour le texte (3:1 pour les grands textes et les icônes utiles),
  y compris sur le verre et sur les halos.
- Cible tactile de 44 × 44 pt au minimum.
- **Aucun état signalé par la seule couleur** : forme, mot et couleur (statuts, jours, puces,
  champs en erreur).
- Focus visible au clavier sur le web ; états désactivés reconnaissables ; erreurs écrites en
  clair à côté du champ.
- Texte agrandi (Dynamic Type, taille de police Android) sans casser les cartes.
- Repli opaque si la transparence est réduite ; animations réduites si demandé.

## 14. Objectif final

« Une plateforme de services premium, moderne, lumineuse et rassurante, avec une identité de
marque forte et une interface Liquid Glass subtile. » Le résultat doit être assez différent du
design actuel pour parler clairement d'une nouvelle version visuelle, sans toucher à ce que
l'application fait.
