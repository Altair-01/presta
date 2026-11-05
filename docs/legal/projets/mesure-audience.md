# Projet — mesure d'audience et de performance du site

> **Scénario futur, inactif et non publié** (05/11/2026). Aucune mesure n'est active : la
> variable `MESURE_AUDIENCE` n'est pas posée, et le site est hébergé chez **Netlify** depuis le
> 03/11/2026, alors que la mesure préparée (`apps/web/src/lib/mesure.ts`) repose sur les outils de
> **Vercel**, servis sous `/_vercel/…` par l'hébergement Vercel. Sur Netlify, ces adresses
> n'existent pas : l'activer demanderait de réexaminer l'outil (celui de Netlify, un autre, ou
> aucun), puis de réécrire la section ci-dessous, d'ajouter le destinataire à la section 5 de la
> politique et sa durée à la section 7, et de déclarer le traitement (dossier CDP, T13).
>
> Conditions : avis de l'avocat sur le fondement (consentement ou autre), outil choisi et
> vérifié (données, lieu de traitement, durée), nouvelle version des textes.

## Texte préparé en octobre 2026 pour les outils de Vercel (à reprendre si l'outil change)


Pour savoir quelles pages sont consultées et si elles s'affichent assez vite, notamment sur
les connexions mobiles, le site prestakonnect.com — pas les applications — utilise deux outils
de son hébergeur, Vercel : Web Analytics (fréquentation) et Speed Insights (rapidité). À chaque
page consultée, ils reçoivent :

- l'adresse de la page **réduite à son modèle** (par exemple « /prestataires/[id] ») : jamais
  l'identifiant d'une fiche, d'une réservation ou d'une conversation, ni le texte d'une
  recherche ou d'un autre paramètre ;
- le site d'où vous arrivez, s'il n'est pas Presta Konnect ;
- votre pays, votre région et votre ville, que Vercel déduit de votre adresse IP ;
- le type d'appareil (téléphone, tablette, ordinateur), son système et son navigateur, et la
  qualité de la connexion (« 4G », « 3G »…) ;
- les temps de chargement et de réaction de la page, avec la désignation technique de
  l'élément concerné (sa place dans la page, jamais son contenu).

Aucun cookie n'est déposé et rien n'est écrit sur votre appareil. Selon Vercel, une visite est
reconnue par une empreinte calculée à partir de la requête, effacée au bout de 24 heures : vous
n'êtes suivi ni d'un jour à l'autre, ni d'un site à l'autre. Les résultats ne sont consultés
que sous forme de statistiques. L'espace de l'équipe n'est pas mesuré.

**Cette mesure n'a lieu qu'avec votre accord**, donné ou refusé dans le bandeau qui s'affiche à
votre première visite (refuser est aussi simple qu'accepter) ; vous changez d'avis à tout moment
par le lien « Gérer les cookies » en bas de page. Votre choix est retenu six mois, puis la
question vous est reposée. Si votre navigateur envoie le signal « Global Privacy Control » ou
« Ne pas me pister », cela vaut refus : rien n'est demandé ni chargé.

> **À valider avant d'activer la mesure** (variable `MESURE_AUDIENCE` du site, inactive au
> 6 octobre 2026) :
> - **fondement** : les autres traitements reposent sur le contrat ou sur une obligation
>   légale. La loi n° 2008-12 (article 33, à vérifier) admet-elle un fondement comparable à
>   l'intérêt légitime du RGPD ? Sinon, le consentement est requis : choix explicite du
>   visiteur avant tout chargement (bandeau), ou renoncement à la mesure ;
> - **empreinte de visite** de 24 heures : donnée anonyme, ou pseudonyme ?
> - **lieu de traitement et durée de conservation** chez Vercel, que sa documentation ne
>   donne pas : le plan Hobby garantit un mois de consultation, et Vercel indique pouvoir
>   garder les données plus longtemps. À lire dans son DPA, ou à lui demander.

