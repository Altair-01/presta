# Sécurité de l'espace administrateur

## Barrières

1. Proxy : `Cache-Control: private, no-store` sur `/admin`, CSP à nonce.
2. Mise en page serveur : session obligatoire, appartenance à l'équipe obligatoire.
3. **Base de données** : chaque fonction `admin_*` exige sa permission ; les tables d'administration
   n'ont aucune règle d'accès (lecture et écriture directes impossibles, même pour un Super Admin).
4. Stockage : pièces de vérification lisibles avec `providers.read` seulement.
5. Clé de service : uniquement dans les fonctions serveur Supabase (`admin-actions`,
   `supprimer-compte`), jamais dans le navigateur ni le dépôt.

## Ce qui n'est jamais exposé

Jetons d'accès ou de rafraîchissement, mots de passe, clés, contenu des conversations. La fiche
utilisateur ne contient pas le téléphone (à la demande, tracé). Vérifié par `scripts/test-admin.mjs`
(« aucun jeton ni mot de passe dans la fiche utilisateur »).

## Tests d'attaque (base locale, `scripts/test-admin.mjs`, 125 contrôles)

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
- Lectures publiques (avis, régions, catégories, fiches, prestations) : sans erreur pour un visiteur.
  Ce contrôle a révélé qu'une règle appelant `a_la_permission()` échouait pour les visiteurs ; la
  fonction leur est désormais accessible (elle répond « non »).

## Limites connues

- Une permission **refusée** n'est pas journalisée quand elle vient du navigateur : l'erreur annule la
  transaction. Les refus de `admin-actions` le sont (réponse sans exception).
- La consultation d'une pièce est journalisée par l'interface avant de générer l'URL ; un membre
  ayant `providers.read` pourrait générer une URL signée directement par l'API de stockage sans passer
  par cette fonction.
- Un compte bloqué garde une session déjà ouverte jusqu'à l'expiration du jeton d'accès (1 h).
