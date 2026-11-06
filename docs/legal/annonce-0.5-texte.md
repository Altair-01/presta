# Annonce de la version 0.5 — texte à valider

> **Proposition, à valider par l'éditrice** (Khady Drame) ; **date d'effet à arbitrer par
> l'avocat**. Rien n'est publié : en recette comme en production, l'annonce 0.5 est un brouillon
> (`annonces_conditions.publiee_le` nul), et le serveur refuse de la publier tant que la date
> d'effet n'est pas fixée (CGU, article 2 : l'information « indique sa date »). Dispositif :
> `annonce-0.5.md`.

## Ce que verront les comptes existants

Un **bandeau** en tête des pages du site, une **carte** en tête de l'accueil de l'application, et
une **notification** dans l'écran Notifications (sans push ni e-mail). Tous dans la langue de la
personne. Elle peut la refermer : **refermer n'est pas accepter**, et rien ne lui est demandé.

Les comptes inscrits en 0.5 ne voient rien. Une build déjà distribuée (sans la carte) ne
montre que la notification.

### Titre

| Français | Anglais |
|---|---|
| Nos conditions évoluent | Our terms are changing |

### Texte

**Français**

> Une nouvelle version (0.5) des conditions d'utilisation et de la politique de confidentialité
> est en ligne. Elle précise nos hébergeurs, la protection de votre adresse avant confirmation et
> le détail des cookies. Aucun paiement ne passe par la plateforme. Vous n'avez rien à faire :
> continuer à utiliser Presta Konnect après la date d'entrée en vigueur vaut application de cette
> version. Si vous ne l'acceptez pas, vous pouvez supprimer votre compte.

**Anglais**

> A new version (0.5) of the terms of use and privacy policy is online. It specifies our hosting
> providers, how your address is protected before confirmation, and the cookie details. No
> payment goes through the platform. You have nothing to do: continuing to use Presta Konnect
> after the effective date means this version applies. If you do not accept it, you can delete
> your account.

### Ligne de date (selon l'arbitrage)

| Cas | Français | Anglais |
|---|---|---|
| Date fixe, ou délai une fois la première présentation **enregistrée par le serveur** | Version 0.5, en vigueur pour votre compte le 21 novembre 2026. | Version 0.5, effective for your account on 21 November 2026. |
| Délai, présentation pas encore enregistrée (premier affichage, hors ligne) | Version 0.5, en vigueur pour votre compte 15 jours après la première présentation de cette annonce. | Version 0.5, effective for your account 15 days after this notice is first shown to you. |
| Repli (ne doit pas paraître en production : la publication est refusée sans date) | Version 0.5 : la date d'entrée en vigueur pour votre compte vous sera communiquée. | Version 0.5: the effective date for your account will be communicated to you. |

*La date du premier cas est un exemple : le jour (à Dakar) de la première présentation + 15 jours.
Avec un délai, aucune date calendaire n'est annoncée avant que le serveur ait enregistré la
présentation : une annonce chargée avant minuit et vue après aurait annoncé la veille. La date
s'affiche dès que le serveur confirme la présentation (revue du 06/11/2026).*

### Liens

Conditions · Confidentialité · Détail des cookies · Mentions légales (version 0.5, dans la langue
de la personne) · **Version précédente : 0.4** (*Previous version: 0.4*), qui mène aux conditions
0.4, elles-mêmes reliées à la politique et aux mentions 0.4. Bouton **Fermer** (*Close*).

### Notification

| | Français | Anglais |
|---|---|---|
| Titre | Nos conditions évoluent | Our terms are changing |
| Texte | La version 0.5 des conditions d'utilisation et de la politique de confidentialité est en ligne. Vous la trouvez dans Profil, rubrique Aide, ou en bas des pages du site. | Version 0.5 of the terms of use and privacy policy is online. You can find it under Profile, Help, or at the bottom of the website pages. |

Toucher la notification ouvre les conditions (application) ou la page `/conditions` (site). Une
build déjà distribuée la montre aussi, mais la toucher ne fait que la marquer lue : le texte dit
donc où trouver les conditions, sans promettre qu'un toucher les ouvre. Elle est écrite dans la
langue connue du compte **au moment de la publication**.

### Version 0.4 pendant la transition

Bandeau en tête de chaque texte 0.4 : « Version précédente 0.4 du 27 octobre 2026, consultable
pendant la transition. Elle n'est plus celle qui s'applique aux nouveaux comptes. Lire la version
0.5 » (*Previous version 0.4 of 27 October 2026, available during the transition. It no longer
applies to new accounts. Read version 0.5*).

## À décider

**Par l'éditrice**
1. Le titre et le texte ci-dessus, en français et en anglais.
2. Les trois changements mis en avant (hébergeurs, adresse, cookies) : en ajouter, en retirer ?
3. La phrase « continuer à utiliser… vaut application » et le renvoi à la suppression du compte
   (reprennent l'article 2 des CGU).

**Par l'avocat**
4. **La date d'effet** pour les comptes existants : une date fixe pour tous, ou **15 jours à
   compter de la première présentation** à chaque compte (lecture de l'article 2 retenue dans
   `publication-0.5.md`). Le dispositif sait faire les deux (`date_effet` ou `delai_jours`).
5. Un compte **jamais présenté** (il ne se connecte pas) : la date part-elle de la notification
   écrite, ou attend-elle sa première connexion ? Aujourd'hui : sa première présentation.
6. **Build déjà distribuée** (sans la carte) : elle n'affiche que la notification. Suffit-elle comme information,
   ou faut-il attendre la nouvelle build ? Le suivi les compte à part (« notifiés », pas
   « présentés »).
7. **Version 0.4 consultable** pendant la transition (demandé dans `annonce-0.5.md`) : elle est
   prête sur `/conditions/0.4`, `/confidentialite/0.4` et `/mentions-legales/0.4`, non indexée.
   Texte archivé : celui que le site a réellement publié en dernier sous le numéro 0.4 (Vercel
   comme hébergeur du site). La correction écrite le 5 novembre (Netlify, Vercel) n'a jamais été
   publiée sous ce numéro et n'est pas dans l'archive ; la 0.5 la porte. Faut-il signaler, à côté
   de l'archive, que l'hébergeur qu'elle nomme n'était plus exact depuis le 3 novembre ? Combien
   de temps la garder en ligne ?

## Une fois validé

L'équipe (Super Admin, second facteur) :
1. inscrit le texte validé et la date dans le brouillon 0.5 (migration ou éditeur SQL) ;
2. appelle `admin_publier_annonce_conditions('0.5', '<raison>')` : début de l'information,
   une notification par compte concerné, au journal ;
3. suit `admin_annonce_conditions_suivi('0.5')` : comptes concernés, notifiés, présentés,
   fermés, par le site ou l'application.

Aucune de ces étapes n'écrit une acceptation.
