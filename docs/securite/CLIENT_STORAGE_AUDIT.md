# Stockage côté client — Presta Konnect

## Web

| Stockage | Clé | Contenu | Sensible |
|---|---|---|---|
| Cookie HttpOnly | `sb-<ref>-auth-token` | session Supabase | oui — illisible par les scripts, voir COOKIE_AUDIT.md |
| Cookie | `langue` | `fr` / `en` | non |
| localStorage | `presta.langue` | `fr` / `en` | non |
| sessionStorage | — | vide | — |
| IndexedDB | — | vide | — |
| Service worker / Cache API | — | aucun | — |

Aucune donnée personnelle (messages, téléphone, adresse, pièces) n'est écrite dans le navigateur. Les pages privées portent `Cache-Control: private, no-store` : elles ne sont conservées ni par le navigateur ni par un proxy, et « Retour » après déconnexion ne les réaffiche pas.

## Mobile

| Stockage | Clé | Contenu | Protection |
|---|---|---|---|
| SecureStore | session Supabase (découpée en morceaux + `__count`) | jetons d'accès et de rafraîchissement | Keychain / Keystore, `WHEN_UNLOCKED_THIS_DEVICE_ONLY` (non sauvegardé, non transféré) |
| SecureStore | `presta.langue` | `fr` / `en` | idem |
| AsyncStorage | `presta.region` | région choisie | non sensible |
| AsyncStorage | `presta.onboarding.vu` | `oui` | non sensible |
| Mémoire | jeton push courant | effacé à la déconnexion | — |
| SecureStore | vérificateur PKCE (`…-code-verifier`) | le temps d'une réinitialisation | trousseau, effacé à l'échange |

Les images ouvertes sont mises en cache par le système d'images (URL signées expirantes).

## Nettoyage à la déconnexion

| Élément | Web | Mobile |
|---|---|---|
| Session | supprimée | supprimée de SecureStore |
| Jeton push | — | ligne `appareils` supprimée avant `signOut` |
| Préférences (langue, région) | conservées (non personnelles) | conservées |

## Seconde passe

- Web : le jeton d'accès (1 h) vit en mémoire de la page, lu à `/api/session` ; plus aucun jeton dans un
  stockage lisible par script.
- Mobile : l'aperçu du sélecteur d'applications est masqué (écran de la marque) dès que l'app quitte le
  premier plan. L'ancienne clé `presta.recuperation.demandee` (flux implicite) est effacée au démarrage.

## Statut : PASS
