# Sécurité de l'espace administrateur

## Barrières

1. Proxy : `Cache-Control: private, no-store` sur `/admin`, CSP à nonce.
2. Mise en page serveur : session obligatoire, appartenance à l'équipe obligatoire, second facteur
   validé (sinon l'écran « Second facteur » remplace l'administration).
3. **Base de données** : chaque fonction `admin_*` exige sa permission ; les tables d'administration
   n'ont aucune règle d'accès (lecture et écriture directes impossibles, même pour un Super Admin).
4. Stockage : pièces de vérification lisibles avec `providers.read` seulement ; pièces des litiges
   (`litiges`, privé) déposées et lues par les deux parties du litige, lues par `disputes.read`.
5. Clé de service : uniquement dans les fonctions serveur Supabase (`admin-actions`,
   `supprimer-compte`), jamais dans le navigateur ni le dépôt.
6. **Second facteur** (07/10/2026, ANO-010) : `a_la_permission()` et `is_admin()` exigent une
   session `aal2` (code TOTP) ; `admin-actions` refuse un jeton `aal1`. Un facteur perdu est retiré
   par un Super Admin (`admin_retirer_facteur`, journalisé : `equipe.retirer_facteur`).
7. **Supervision** (ANO-014) : refus de permission en série, changements dans l'équipe,
   réinitialisations répétées et comptes multiples sur une même adresse IP déclenchent un e-mail aux
   Super Admins (tâche `supervision`, toutes les 15 min) ; erreurs du site et de l'appli regroupées
   dans Administration → Supervision.

## Ce qui n'est jamais exposé

Jetons d'accès ou de rafraîchissement, mots de passe, clés, contenu des conversations. La fiche
utilisateur ne contient pas le téléphone (à la demande, tracé). Vérifié par `scripts/test-admin.mjs`
(« aucun jeton ni mot de passe dans la fiche utilisateur », « sessions listées, sans aucun jeton »).

- Sessions : appareil, adresse IP et dates seulement.
- Litiges : un fil propre, distinct de la conversation privée des parties ; les notes internes ne
  sortent jamais vers les parties (`mon_litige` les exclut en base).
- Seule exception, encadrée : l'export des données d'une personne contient les messages qu'**elle** a
  écrits, parce qu'ils font partie de ses données. Il n'est possible que pour sa demande d'accès ou
  de portabilité en cours, et il est journalisé. Les messages reçus d'autres personnes n'y figurent
  pas.

## Tests d'attaque (base locale, `scripts/test-admin.mjs`, 173 contrôles)

- Anonyme et utilisateur ordinaire : les 17 fonctions d'administration refusent ; `admin_bloquer`,
  `permission_de`, `journaliser` inaccessibles ; lecture directe des 5 tables d'administration vide.
- Élévation de privilège : impossible de s'ajouter à l'équipe, de changer son statut ou son rôle.
- Accès horizontal par rôle : Finance ne lit ni les utilisateurs, ni les pièces, ni le journal, ne
  valide pas ; Modération ne sanctionne pas ; Opérations ne gère pas l'équipe.
- IDOR : l'identité vient toujours du jeton (`auth.uid()`), jamais d'un paramètre ; une ressource
  inconnue renvoie « introuvable ».
- Effets réels des sanctions : prestataire suspendu absent de la recherche et des lectures publiques,
  plus de nouvelle demande ; compte bloqué : connexion refusée.
- Journal : modification et suppression refusées, même avec la clé de service.
- Signalements : impossible sans compte, sur soi-même, ou sur un message d'une conversation d'autrui ;
  table illisible en direct ; la fiche d'un signalement de message ne contient que ce message.
- Avis : l'auteur ne peut pas toucher aux champs de modération ; un avis masqué n'est lisible que par
  son auteur et l'équipe, et sort de la note.
- Effets réels : métier, région ou prestation désactivés sortent des lectures publiques et de la
  recherche.
- Litiges : impossibles sur une demande en attente ou pour un tiers ; un seul ouvert par réservation ;
  un tiers ne lit ni le litige ni ses pièces, ne dépose rien ; une pièce d'un autre dossier est
  refusée ; Finance n'y a aucun accès ; les notes internes restent invisibles des parties ; plus de
  réponse une fois le litige clos ; aucune lecture directe des tables.
- Paramètres : Finance ne les modifie pas ; valeur hors bornes refusée ; après une modification, un
  client peut toujours créer une demande (règle lue par un déclencheur aux droits de l'utilisateur)
  et le nouveau délai s'applique.
- Données personnelles : export impossible tant que la demande n'est pas prise en charge ;
  Modération n'y a pas accès ; traitement sans réponse refusé ; export journalisé.
- Sessions : Finance ne les voit pas ; une session révoquée ne se rafraîchit plus ; révocation
  journalisée.
- Exports : Finance exporte les réservations mais pas les utilisateurs ; Modération n'exporte rien ;
  chaque export journalisé.
- Lectures publiques (avis, régions, catégories, fiches, prestations) : sans erreur pour un visiteur.
  Ce contrôle a révélé qu'une règle appelant `a_la_permission()` échouait pour les visiteurs ; la
  fonction leur est désormais accessible (elle répond « non »).

## Audit de sécurité (lot 4, 27/09/2026)

**Invariants de la base**, lus dans le catalogue Postgres à chaque exécution de
`scripts/audit-securite.py` (10 contrôles ; chacun a été vérifié en le cassant volontairement) :

- toutes les tables publiques ont la RLS ;
- toute fonction `SECURITY DEFINER` fixe son `search_path` ;
- toute fonction `admin_*` accessible aux comptes connectés porte une garde (`exiger`,
  `a_la_permission`, `is_admin`, ou le seul compte appelant pour `admin_moi`) ;
- un visiteur n'exécute que les fonctions privilégiées prévues (recherche, calendrier, lectures
  booléennes sur lui-même, paramètres) ;
- les fonctions réservées au serveur (`journaliser`, `permission_de`, `admin_bloquer`, `envoyer_expo`,
  `notifier_litige`, `consigner_suppression_compte`, suppression de compte) sont fermées aux
  utilisateurs ;
- un visiteur n'a aucun droit d'écriture sur les tables, et aucun rôle d'API ne détient `TRUNCATE` ;
- les tables d'administration n'ont aucun droit direct ;
- le journal garde ses déclencheurs d'inaltérabilité ;
- les compartiments `messages`, `verifications` et `litiges` sont privés.

**Durcissement appliqué** (`20261004100000_durcissement_droits.sql`) : les droits d'écriture des
visiteurs sur les tables publiques, hérités des droits par défaut de Supabase, sont retirés. La RLS
les refusait déjà ; les droits les refusent désormais aussi. `TRUNCATE` (qui ignore la RLS),
`REFERENCES` et `TRIGGER` sont retirés aux comptes connectés.

**Revue du code web** : aucun HTML injecté (`dangerouslySetInnerHTML`, `innerHTML`, `eval`) ; la
destination après connexion est limitée aux chemins internes (`destinationSure`) ; les liens du
journal sont construits à partir de chemins fixes ; les URL de pièces sont des URL signées du
stockage ; `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `nosniff`, HSTS et
`Permissions-Policy` sont en place ; les réponses de `/admin` ne sont jamais mises en cache.

**Base en ligne** : droits relus après chaque envoi de migration, sur un export du schéma (sans
données). Les fonctions `admin_*` ne sont exécutables que par les comptes connectés, les fonctions
réservées au serveur par la clé de service seulement, et les tables d'administration n'ont aucun
droit direct. Sondes en lecture seule avec la clé publique : les lectures publiques répondent, les
tables d'administration et les litiges restent illisibles.

## Limites connues

- Une permission **refusée** n'est pas journalisée quand elle vient du navigateur : l'erreur annule la
  transaction. Les refus de `admin-actions` le sont (réponse sans exception).
- La consultation d'une pièce est journalisée par l'interface avant de générer l'URL ; un membre
  ayant `providers.read` pourrait générer une URL signée directement par l'API de stockage sans passer
  par cette fonction.
- Un compte bloqué, ou dont les sessions sont révoquées, garde son jeton d'accès déjà délivré
  jusqu'à son expiration (1 h au plus).
- Les tentatives de connexion échouées ne sont pas journalisées par Supabase Auth : le tableau de
  sécurité ne peut pas détecter une attaque par force brute (le CAPTCHA et les limites de débit de
  Supabase la freinent). Les alertes de la page Sécurité sont aussi envoyées par e-mail aux Super
  Admins depuis le 07/10/2026 (tâche `supervision`), une fois par 6 h au plus.
- Un membre qui perd son téléphone ne peut plus entrer dans l'administration tant qu'un Super Admin
  n'a pas retiré son facteur ; si c'est le seul Super Admin, il faut retirer le facteur dans le
  tableau de bord Supabase (Authentication → Users → le compte → facteurs).
- L'export des données d'une personne est un fichier téléchargé par un membre de l'équipe ; sa
  transmission à la personne se fait hors de la plateforme.
- Une pièce jointe de litige est déposée avant l'envoi du message : si l'envoi échoue, le fichier
  reste dans le dossier du litige sans être rattaché à un message.
