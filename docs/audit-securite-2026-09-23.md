# Audit de sécurité — Presta Konnect

**Date** : 23 septembre 2026
**Périmètre** : dépôt `presta` au commit `debc43b` — application mobile Expo/React Native
(`apps/mobile`), paquets partagés (`packages/*`), schéma et politiques Supabase
(`supabase/migrations`, 27 migrations), configuration et dépendances. 9 575 lignes.
**Méthode** : lecture intégrale du code et des migrations, introspection de la base
(privilèges, RLS, `search_path`), **simulation d'attaques exécutées** contre la base locale
sous les rôles `anon` et `authenticated`, audit des dépendances (`pnpm audit`), recherche de
secrets dans les fichiers suivis et l'historique Git.

---

## 1. Résumé exécutif

L'architecture repose sur le bon principe : **l'autorisation est dans la base**, pas dans
l'application. Chaque table a la Row Level Security activée, les transitions d'état sensibles
sont verrouillées par des triggers, et l'application n'utilise que la clé publique. Les
attaques les plus classiques contre ce type de produit ont été tentées et **ont toutes
échoué** : auto-promotion en administrateur, auto-attribution du badge vérifié,
auto-déclaration d'un paiement, réservation au nom d'autrui, lecture des messages d'autrui,
forge de notifications, lecture des données par un visiteur non connecté.

**Aucune vulnérabilité critique n'a été trouvée.** Les failles identifiées sont
principalement des **contrôles d'accès incomplets à l'insertion** (le verrouillage est
rigoureux en modification, plus permissif en création) et des **réglages d'authentification**
encore en configuration de développement.

| Criticité | Nombre | Dont vérifiées par exploitation |
|---|---|---|
| Critique | 0 | — |
| Haute | 3 | 2 |
| Moyenne | 7 | 5 |
| Faible | 11 | 4 |
| Informationnelle | 6 | — |

**Les trois corrections prioritaires**, dans l'ordre :

1. **H2** — un client peut forger le délai de réponse d'une demande et déclencher
   immédiatement le signalement « ce prestataire ne répond pas » auprès du client et de toute
   l'équipe. Atteinte à la réputation d'un prestataire, à volonté. *Exploitation vérifiée.*
2. **H1** — la confirmation d'e-mail est désactivée : n'importe qui peut créer un compte avec
   l'adresse d'autrui. À rétablir avant la bêta (déjà identifié, redit ici pour mémoire).
3. **H3** — un lien profond malveillant peut connecter la victime au compte de l'attaquant
   (fixation de session), parce que l'application accepte tout lien de type `recovery` sans
   avoir demandé de réinitialisation.

---

## 1 bis. État au 23 septembre, après correction

Tout ce qui suit a été corrigé, appliqué en local **et** poussé sur le projet distant le jour
même (migration `20260923150000_durcissement_securite.sql` et correctifs applicatifs), puis
revérifié en rejouant les attaques.

| Constat | État | Vérification |
|---|---|---|
| H2 — délai de réponse forgeable | **corrigé** | le délai forgé à J-10 est remplacé par le serveur, la trace de signalement effacée |
| H3 — fixation de session par lien | **corrigé** | un lien de récupération non sollicité depuis l'appareil est ignoré (fenêtre de 30 min) |
| M1 — réservation chez un non publié | **corrigé** | refusée par la politique ; réservation normale toujours acceptée |
| M2 — téléphone exposé à la contrepartie | **corrigé** | colonne déplacée dans `profils_contact`, lisible par son seul propriétaire |
| M3 — badge conservé après changement d'identité | **corrigé** | changer de nom, de métier ou de région fait retomber le badge ; changer la description ne le touche pas ; l'auto-attribution reste refusée |
| M4 — URL de photo arbitraire | **corrigé** | seules les URL de notre stockage sont acceptées, 10 photos au plus |
| M5 — politique de mot de passe | **corrigé côté réglages** | 8 caractères, majuscule et chiffre exigés à la création ; la connexion n'impose rien de plus aux comptes existants |
| M6 — champs texte sans borne | **corrigé** | description 2 000, nom 120, zones 30 × 80, commentaire d'avis 2 000, message 2 000 |
| M7 — demandes illimitées | **corrigé** | la 4ᵉ demande en attente chez le même prestataire est refusée |
| L1 — fonctions RLS-bypass ouvertes | **corrigé** | recherche passée en `security definer`, fonctions d'appui révoquées ; recherche et calendrier fonctionnent toujours pour un visiteur |
| L2 — `fil_ouvert` bavard | **corrigé** | la réponse est réservée aux participants |
| L3 — jokers `LIKE` | **corrigé** | `%` ne renvoie plus tout le catalogue ; la recherche normale est inchangée |
| L4 — énumération de comptes | **corrigé** | message d'inscription neutre |
| L5 — `reservation_id` public | **corrigé** | retiré de la vue `avis_publics` |
| L6 — jetons restaurables ailleurs | **corrigé** | `WHEN_UNLOCKED_THIS_DEVICE_ONLY` |
| L7 — rôle libre à l'insertion du profil | **corrigé** | `role in ('client','prestataire')` |
| L8 — droits inutiles sur `categories` | **corrigé** | écriture révoquée |
| L9 — durée du lien | **corrigé** | 30 minutes, conforme au texte affiché |
| I1 — `search_path` non figé | **corrigé** | figé sur les 4 fonctions restantes |
| H1 — confirmation d'e-mail | **reporté volontairement** | maintenue désactivée pour les tests en développement ; à réactiver avec le SMTP avant la bêta |
| L10, L11, I2 à I6 | **ouverts** | voir le plan, sans urgence |

Une régression a été introduite puis corrigée pendant l'application : la règle de force du
mot de passe s'appliquait aussi à l'écran de connexion, ce qui aurait empêché les comptes
existants de se connecter. Une règle de création n'a rien à faire à la connexion.

**Réglages à reporter sur le projet distant** (ils ne passent pas par une migration, et
`supabase config push` est proscrit sur ce projet) : longueur minimale 8, exigences de
composition, `secure_password_change`, expiration des liens à 30 minutes, captcha.

---

## 2. Ce qui est solide

Ces points sont établis par l'exécution, pas par la lecture :

- **RLS active sur les 10 tables**, avec des politiques par rôle (`anon`, `authenticated`) et
  des privilèges de table explicites (`20260921100000_droits_des_roles.sql`) — le piège
  classique « policies correctes mais GRANT manquant » a été traité.
- **Escalade de privilèges impossible** : le rôle du profil est verrouillé par trigger
  (`profils_prevent_role_escalation`), et le rôle demandé à l'inscription passe par une liste
  blanche dans `handle_new_user` — `admin` y retombe sur `client`.
- **Badge « vérifié » non auto-attribuable** (`prestataires_prevent_self_verification`).
- **Statut de paiement non modifiable** par le client ou le prestataire
  (`reservations_guard_update`) : la place est prête pour un webhook en `service_role`.
- **Cloisonnement des conversations** : un tiers ne peut ni lire ni écrire dans un fil
  (`est_participant`, en `security definer` pour éviter la récursion de politiques).
- **Visiteur non connecté** : 0 profil, 0 réservation, 0 message, 0 notification lisibles.
- **Jetons de session dans l'enclave sécurisée** (Keychain/Keystore) avec fragmentation, et
  jamais dans le stockage non chiffré.
- **Aucun secret versionné**, ni dans les fichiers suivis ni dans l'historique Git ;
  `.gitignore` correct ; seule la clé publique `anon` est embarquée, par conception.
- **Aucune injection SQL possible** : tout passe par PostgREST et des fonctions SQL
  paramétrées ; aucune concaténation de requête dans le code.
- **Chaîne d'approvisionnement saine** : toutes les dépendances viennent du registre npm,
  lockfile v9 figé, gestionnaire épinglé (`pnpm@10.32.1`).

---

## 3. Vulnérabilités — criticité haute

### H1 — Confirmation d'e-mail désactivée, inscription ouverte
**CWE-287 (authentification incorrecte) · OWASP A07:2021**
**Fichier** : `supabase/config.toml:221` (`enable_confirmations = false`), réglage identique
sur le projet distant.

**Scénario.** Un attaquant s'inscrit avec `victime@exemple.sn`, une adresse qu'il ne contrôle
pas. Le compte est immédiatement utilisable : il peut réserver, écrire à des prestataires et
se faire passer pour cette personne. Quand la vraie propriétaire de l'adresse voudra
s'inscrire, l'adresse sera prise. Sans confirmation, aucune adresse n'est une preuve
d'identité.

**Correctif.** Avant la bêta, dans l'ordre : brancher un vrai service SMTP (Resend, SendGrid),
puis réactiver « Confirm email », puis supprimer le compte de test `omzosonko@gmail.com`.
Ce point est déjà dans la liste avant-prod ; il est répété ici parce qu'il conditionne la
valeur de tout le reste du modèle de confiance.

---

### H2 — Le délai de réponse de 48 h est forgeable par le client *(exploitation vérifiée)*
**CWE-639 (contournement d'autorisation par paramètre) · CWE-20 · OWASP A01:2021**
**Fichiers** : `supabase/migrations/20260918100400_create_reservations.sql:99-106`
(politique d'insertion) et `20260922100000_notifications_et_delai_reponse.sql:71`
(colonne `reponse_attendue_avant`).

La politique d'insertion ne contrôle que trois colonnes (`client_id`, `statut`,
`acompte_statut`). Toutes les autres sont libres, dont `reponse_attendue_avant` et
`signalee_sans_reponse_le` — que le trigger de modification verrouille pourtant
scrupuleusement *après* création (ligne 103).

**Scénario d'exploitation, exécuté :**

```sql
-- en tant que client authentifié, via l'API publique
insert into reservations (prestataire_id, client_id, date_evenement, type_creneau,
                          reponse_attendue_avant)
values ('<prestataire>', auth.uid(), current_date + 40, 'journee', now() - interval '10 days');
-- => réservation créée avec un délai expiré depuis 10 jours
```

Résultat observé : `reponse_attendue_avant = 2026-09-13` sur une demande créée le 23/09.
La tâche `signaler_demandes_sans_reponse()` tourne toutes les 15 minutes : à son prochain
passage, elle notifie le client **et tous les profils `admin`** que ce prestataire n'a pas
répondu dans les délais — alors qu'il n'a jamais eu une seconde pour le faire. Répété en
boucle, c'est du dénigrement automatisé contre un concurrent et du bruit permanent pour
l'équipe. La variante inverse (`signalee_sans_reponse_le` pré-rempli) désactive au contraire
la protection du client.

**Correctif** — imposer ces colonnes côté serveur, comme le fait déjà la modification :

```sql
-- nouvelle migration
create or replace function public.reservations_guard_insert()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  -- Les traitements serveur (webhook, tâche planifiée) gardent la main.
  if auth.role() = 'service_role' or current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  -- Le délai de réponse et la trace de signalement appartiennent au serveur.
  new.reponse_attendue_avant := now() + interval '48 hours';
  new.signalee_sans_reponse_le := null;
  new.created_at := now();
  return new;
end;
$$;

create trigger reservations_insert_guard
  before insert on public.reservations
  for each row execute function public.reservations_guard_insert();
```

---

### H3 — Fixation de session par lien profond
**CWE-384 (fixation de session) · OWASP A07:2021**
**Fichier** : `apps/mobile/src/lib/lienRecuperation.ts:31-37`

```ts
if (!t || t.type !== 'recovery') return;
const { error } = await supabase.auth.setSession({ access_token: …, refresh_token: … });
```

Le contrôle de type est bon — il empêche qu'un lien quelconque ouvre une session — mais
l'application **n'a aucune trace du fait qu'elle a demandé une réinitialisation**. Tout lien
`presta://…#access_token=…&type=recovery` ouvert sur le téléphone est accepté.

**Scénario.** L'attaquant déclenche une réinitialisation sur *son propre* compte, récupère le
lien reçu, et l'envoie à la victime (SMS, WhatsApp, QR code : « votre réservation est
confirmée, voir ici »). Au clic, la victime est silencieusement connectée **au compte de
l'attaquant**. Elle poursuit son parcours en croyant être chez elle : la demande de
réservation qu'elle envoie, son message, son lieu et son numéro d'événement atterrissent dans
le compte de l'attaquant, qui les lit à loisir. C'est l'inverse d'un vol de session : on ne
prend pas le compte de la victime, on lui prête le sien pour aspirer ce qu'elle y dépose.

**Correctif** — n'accepter un lien de récupération que si l'application l'a demandé, et
seulement pour un temps court :

```ts
// lors de l'envoi (MotDePasseOublieScreen)
await AsyncStorage.setItem('presta.recuperation.demandee', String(Date.now()));

// à la réception (lienRecuperation.ts)
const demandee = Number(await AsyncStorage.getItem('presta.recuperation.demandee') ?? 0);
if (Date.now() - demandee > 30 * 60 * 1000) return; // lien non sollicité : ignoré
await AsyncStorage.removeItem('presta.recuperation.demandee');
```

Défense complémentaire : si une session est déjà ouverte et que l'e-mail du jeton entrant en
diffère, demander confirmation avant de changer de compte.

---

## 4. Vulnérabilités — criticité moyenne

### M1 — On peut réserver chez un prestataire non publié *(vérifié)*
**CWE-863 (autorisation incorrecte) · OWASP A01:2021**
**Fichier** : `20260918100400_create_reservations.sql:99-106`

Le catalogue ne montre que les fiches vérifiées, et la lecture le garantit
(`prestataires_select_verifies`). L'insertion, elle, ne le vérifie pas : avec l'identifiant
d'une fiche non vérifiée, une réservation est acceptée — vérifié en base. Le client se
retrouve en relation contractuelle et en conversation avec un profil que l'équipe n'a pas
validé, hors de toute vitrine. Un prestataire refusé à la vérification peut ainsi continuer à
recevoir des demandes en diffusant son lien.

**Correctif :**

```sql
drop policy "reservations_insert_client" on public.reservations;

create policy "reservations_insert_client"
  on public.reservations for insert
  to authenticated
  with check (
    client_id = auth.uid()
    and statut = 'en_attente'
    and acompte_statut = 'non_paye'
    -- On ne réserve que chez un prestataire publié.
    and exists (
      select 1 from public.prestataires p
      where p.id = prestataire_id and p.verifie
    )
  );
```

---

### M2 — Le profil complet de la contrepartie est exposé dès la demande *(vérifié)*
**CWE-359 (exposition de données personnelles) · OWASP A01:2021**
**Fichier** : `20260922100200_profils_contreparties.sql:20-24`

La politique `profils_select_contreparties` ouvre **toute la ligne** `profils` — `role`,
`nom_complet`, `telephone`, `avatar_url`, dates — dès qu'une réservation lie deux personnes,
quel que soit son statut. L'application n'affiche que le nom, mais l'API rend le reste
lisible.

**Scénario.** Un compte créé en deux minutes envoie une demande de réservation à un
prestataire, puis lit son numéro de téléphone par l'API — sans confirmation, sans paiement,
sans que le prestataire ait répondu. Répété sur le catalogue entier, c'est une base de
prospection constituée à partir de vos prestataires vérifiés. Le numéro n'est pas encore
renseigné dans l'application, ce qui limite l'impact aujourd'hui, mais la colonne existe et
sera remplie.

**Correctif** — n'exposer que ce que l'écran affiche, via une vue dédiée, sur le modèle déjà
utilisé pour `avis_publics` :

```sql
drop policy "profils_select_contreparties" on public.profils;

create or replace view public.profils_contreparties
with (security_invoker = false) as
select p.id, p.nom_complet
from public.profils p
where public.est_contrepartie(p.id);

grant select on public.profils_contreparties to authenticated;
```

Le téléphone ne devient visible qu'après confirmation, et par une vue distincte si le métier
l'exige.

---

### M3 — Le badge « vérifié » survit au changement complet de la fiche *(vérifié)*
**CWE-863 · contournement du contrôle de confiance**
**Fichier** : `20260918100200_create_prestataires.sql:71-75`

Le badge ne peut pas être auto-attribué — c'est bien gardé. Mais rien ne le remet en cause
quand la fiche change d'identité. Vérifié en base : un prestataire vérifié a remplacé son nom
d'entreprise, sa description et ses photos en une requête, **en conservant le badge**.

**Scénario.** Se faire vérifier avec une activité irréprochable et un dossier propre, puis
basculer la fiche vers une autre activité, un autre nom, d'autres photos. Le badge « Profil
vérifié par l'équipe » continue de s'afficher sur un contenu que personne n'a contrôlé. C'est
précisément la garantie que vend la plateforme.

**Correctif** — toute modification d'un champ identifiant fait retomber la fiche en
vérification :

```sql
create or replace function public.prestataires_revalider_si_identite_change()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if auth.role() = 'service_role' or public.is_admin() then
    return new;
  end if;
  if old.verifie and (
       new.nom_entreprise is distinct from old.nom_entreprise
    or new.category_id    is distinct from old.category_id
    or new.region         is distinct from old.region
  ) then
    new.verifie := false;
    new.verifie_at := null;
  end if;
  return new;
end;
$$;

create trigger prestataires_revalidation
  before update on public.prestataires
  for each row execute function public.prestataires_revalider_si_identite_change();
```

Prévoir le message correspondant dans « Ma fiche » : *« Changer votre métier ou votre nom
d'entreprise remet votre fiche en vérification. »*

---

### M4 — URLs de photos non validées, chargées par tous les appareils *(vérifié)*
**CWE-20 · CWE-918 (côté client) · OWASP A10:2021**
**Fichiers** : `20260918100600_prestataires_add_photos_tarif.sql:4` (colonne `photos text[]`,
aucune contrainte) et `apps/mobile/src/components/CartePrestataire.tsx:84` (`<Image
source={{ uri: p.photo }} />`).

Vérifié : un prestataire a inscrit `https://serveur-attaquant.example/pixel.png` dans ses
photos par simple `update`. Cette URL est ensuite chargée par **le téléphone de chaque
visiteur** affichant les résultats de recherche ou l'accueil.

**Conséquences.** L'attaquant reçoit l'adresse IP, l'agent et l'horodatage de chaque personne
qui voit sa carte — un mouchard, sans consentement, sur une application qui promet la
confiance. Il peut aussi pointer une URL interne (`http://10.0.0.1/…`) pour sonder le réseau
du visiteur, servir une image démesurée pour saturer l'appareil, ou basculer le contenu après
validation.

**Correctif** — n'accepter que des URLs de votre propre stockage, et borner le tableau :

```sql
alter table public.prestataires
  add constraint prestataires_photos_domaine check (
    array_length(photos, 1) is null
    or (array_length(photos, 1) <= 10
        and not exists (
          select 1 from unnest(photos) u
          where u !~ '^https://cvqzuwkmphngmutdpule\.supabase\.co/storage/v1/object/public/'
        ))
  );
```

Quand l'envoi de photos sera implémenté, il devra passer par Supabase Storage (bucket dédié,
politiques d'écriture par propriétaire, types MIME et taille contraints).

---

### M5 — Politique de mot de passe faible et changement sans réauthentification
**CWE-521 (mot de passe insuffisant) · CWE-306 · OWASP A07:2021**
**Fichier** : `supabase/config.toml:177,180,223`

- `minimum_password_length = 6` côté serveur, alors que l'application exige 8
  (`packages/schemas/src/index.ts`). L'API accepte donc 6 caractères : la règle du formulaire
  n'est pas une règle.
- `password_requirements = ""` : `123456` passe.
- `secure_password_change = false` : un téléphone laissé déverrouillé, ou une session volée,
  permet de changer le mot de passe **sans redemander l'ancien**, donc de verrouiller le
  propriétaire hors de son compte.
- Aucun captcha (`[auth.captcha]` commenté) : bourrage d'identifiants et inscriptions
  automatisées sans friction.

**Correctif** (réglages du projet distant, tableau de bord) : longueur minimale 8,
`password_requirements = "lower_upper_letters_digits"`, `secure_password_change = true`,
captcha hCaptcha/Turnstile activé sur inscription et connexion.

---

### M6 — Champs texte sans borne côté serveur *(vérifié)*
**CWE-770 (consommation de ressources sans limite) · OWASP A04:2021**
**Fichier** : `20260918100200_create_prestataires.sql` (colonnes `nom_entreprise`,
`description`) ; même remarque pour `avis.commentaire` et `profils.nom_complet`.

Vérifié : un prestataire a enregistré une description de **2 000 000 de caractères** et un nom
d'entreprise de 5 000. `reservations.lieu` (200) et `messages.contenu` (2 000) sont bien
bornés — la protection existe donc ailleurs, elle a juste été oubliée ici.

**Conséquence.** Ces 2 Mo sont renvoyés à **chaque** client qui ouvre la fiche : facture de
bande passante, application qui rame, et mise en page détruite par un nom sur 5 000
caractères. Les limites Zod côté application ne protègent rien : l'API est directement
accessible avec la clé publique.

**Correctif :**

```sql
alter table public.prestataires
  add constraint prestataires_nom_len check (char_length(nom_entreprise) between 2 and 120),
  add constraint prestataires_description_len check (description is null or char_length(description) <= 2000),
  add constraint prestataires_zones_len check (array_length(zones_intervention, 1) is null or array_length(zones_intervention, 1) <= 30);

alter table public.avis
  add constraint avis_commentaire_len check (commentaire is null or char_length(commentaire) <= 2000);

alter table public.profils
  add constraint profils_nom_len check (nom_complet is null or char_length(nom_complet) <= 120),
  add constraint profils_telephone_len check (telephone is null or char_length(telephone) <= 20);

alter table public.reservations
  add constraint reservations_message_len check (message is null or char_length(message) <= 2000);
```

---

### M7 — Aucune limite au nombre de demandes envoyées
**CWE-770 · OWASP A04:2021**
**Fichier** : `20260918100400_create_reservations.sql:99`

Rien ne limite le nombre de réservations qu'un compte peut créer. Chaque demande déclenche un
message et une notification chez le prestataire. Un compte peut donc noyer un prestataire sous
des centaines de demandes — harcèlement ciblé, et calendrier illisible. Combiné à **H1**
(inscription sans confirmation), l'opération est automatisable à volonté.

**Correctif** — plafonner les demandes en attente par couple client/prestataire :

```sql
create or replace function public.reservations_limiter_demandes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  en_cours int;
begin
  if auth.role() = 'service_role' or current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  select count(*) into en_cours
  from public.reservations
  where client_id = new.client_id
    and prestataire_id = new.prestataire_id
    and statut = 'en_attente';
  if en_cours >= 3 then
    raise exception 'Trop de demandes en attente chez ce prestataire'
      using errcode = 'P0001', hint = 'trop_de_demandes';
  end if;
  return new;
end;
$$;

create trigger reservations_limite_demandes
  before insert on public.reservations
  for each row execute function public.reservations_limiter_demandes();
```

À compléter par une limite globale par heure et par compte quand le trafic le justifiera.

---

## 5. Vulnérabilités — criticité faible

### L1 — Fonctions `security definer` exécutables par tous, contournant la RLS *(vérifié)*
**CWE-732 (privilèges incorrects)** · `20260922200100_disponibilites_programmees.sql:62,101`

`ouvertures_du_jour` et `occupations_du_jour` s'exécutent avec les droits du propriétaire et
n'ont jamais été révoquées : `anon` les appelle directement. Vérifié — le planning d'un
prestataire **non vérifié** (donc invisible au catalogue) a été lu par un visiteur anonyme,
alors que `calendrier_prestataire`, la fonction prévue pour cet usage, filtre correctement sur
`verifie`. Exploitation limitée : il faut connaître l'UUID de la fiche.

Même remarque pour les fonctions de trigger `handle_new_user` et `notifier_reservation`,
exécutables par `public` (sans effet : appelées hors trigger, elles échouent).

**Correctif, avec une précaution importante** : `rechercher_prestataires` est en
`security invoker` et appelle ces deux fonctions. Les révoquer sans plus casserait la
recherche. Il faut donc d'abord passer la recherche en `security definer` — elle filtre déjà
elle-même sur `verifie` :

```sql
alter function public.rechercher_prestataires(text, text, text, date, int, numeric, boolean, int)
  security definer;

revoke all on function public.ouvertures_du_jour(uuid, date)        from public, anon, authenticated;
revoke all on function public.occupations_du_jour(uuid, date, uuid) from public, anon, authenticated;
revoke all on function public.handle_new_user()                     from public, anon, authenticated;
revoke all on function public.notifier_reservation()                from public, anon, authenticated;
```

À vérifier après coup : la recherche et le calendrier répondent toujours pour `anon`.

### L2 — `fil_ouvert` divulgue l'état d'une réservation *(vérifié)*
**CWE-200** · `20260922100100_messagerie.sql:41-50`
Appelée par `anon` avec l'UUID d'une réservation quelconque, la fonction répond `true`/`false`
selon son statut. Sans moyen de deviner un UUID v4, la portée est théorique.
**Correctif** : ajouter `and public.est_participant(reservation)` dans la fonction, ou la
révoquer pour `anon`.

### L3 — Jokers `LIKE` injectables dans la recherche *(vérifié)*
**CWE-150 (neutralisation incorrecte des caractères spéciaux)** ·
`20260923100000_recherche_prestataires.sql:50-60`
Le terme de recherche est inséré dans un motif `LIKE` sans échappement : `%` renvoie tout le
catalogue, `_` aussi. Ce n'est **pas** une injection SQL (la requête est paramétrée), mais un
détournement du filtre, et un motif comme `%%%%%%%%` coûte cher en CPU.
**Correctif** : échapper dans `sans_accent` —
`replace(replace(replace(t, '\', '\\'), '%', '\%'), '_', '\_')`.

### L4 — Énumération de comptes à l'inscription
**CWE-204** · `apps/mobile/src/screens/AuthScreen.tsx:76`
`setErreurs({ general: error.message })` affiche le message brut de Supabase, dont
« User already registered ». La connexion, elle, est correctement générique. Un attaquant
teste donc une liste d'adresses et apprend lesquelles ont un compte.
**Correctif** : message neutre unique — *« Si cette adresse n'a pas déjà un compte, vous allez
recevoir un e-mail de confirmation. »*

### L5 — `avis_publics` expose `reservation_id`
**CWE-200** · `20260923140000_avis_publics.sql:12`
La vue est publique et renvoie l'identifiant de la réservation. Combiné à **L2**, cela permet
d'apprendre l'état d'une réservation à partir d'un avis public.
**Correctif** : retirer `reservation_id` et `prestataire_id` n'étant utile qu'au filtrage,
garder ce dernier et supprimer le premier de la liste des colonnes.

### L6 — Jetons de session restaurables sur un autre appareil
**CWE-522 (identifiants insuffisamment protégés)** ·
`apps/mobile/src/lib/secureStorage.ts:44,50,52`
`SecureStore.setItemAsync` est appelé sans `keychainAccessible`. Par défaut, les entrées sont
incluses dans les sauvegardes chiffrées et restaurées sur un nouvel appareil : le jeton de
rafraîchissement suit la sauvegarde.
**Correctif** :

```ts
const OPTIONS = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
await SecureStore.setItemAsync(key, value, OPTIONS);
```

### L7 — L'insertion d'un profil n'impose pas le rôle
**CWE-269 (gestion de privilèges incorrecte)** · `20260918100000_create_profils.sql:77-80`
`profils_insert_own` ne contrôle que l'identifiant : un `insert` avec `role = 'admin'` passerait
la politique. En pratique c'est inatteignable (la ligne existe déjà depuis `handle_new_user`,
et la clé primaire bloque), mais la défense ne doit pas reposer sur un accident.
**Correctif** : `with check (id = auth.uid() and role in ('client', 'prestataire'))`.

### L8 — Privilèges trop larges sur `categories`
**CWE-732** · `20260921100000_droits_des_roles.sql`
`insert, update, delete` sont accordés à `authenticated` alors qu'aucune politique d'écriture
n'existe (RLS bloque donc tout). Le jour où une politique d'écriture est ajoutée pour un
besoin précis, ces droits deviendront actifs sans qu'on y pense.
**Correctif** : `revoke insert, update, delete on public.categories from authenticated;`

### L9 — Durée du lien de réinitialisation : 1 h, annoncée 30 min
`supabase/config.toml:229` (`otp_expiry = 3600`) contre
`MotDePasseOublieScreen.tsx` (« Il expire dans 30 minutes »). Fenêtre d'utilisation d'un lien
intercepté deux fois plus longue qu'annoncé.
**Correctif** : `otp_expiry = 1800`, et aligner le texte.

### L10 — Le message de demande peut imiter les lignes système
**CWE-451 (présentation trompeuse)** · `20260922200000_reservations_creneaux.sql:126-129`
Le premier message du fil concatène des lignes générées (`Créneau`, `Lieu`, `Personnes`) puis
le texte libre du client. Celui-ci peut écrire de fausses lignes de ce format pour afficher un
créneau ou un lieu différents de la réservation réelle.
**Correctif** : afficher la carte de demande **uniquement** à partir des colonnes de la
réservation (déjà le cas dans `FilScreen`), et ne pas stocker les métadonnées dans le texte —
ou préfixer le texte libre par un séparateur non reproductible.

### L11 — Dépendance vulnérable : `uuid < 11.1.1`
**CVE-2026-41907, sévérité modérée** — chemin `expo > @expo/config-plugins > xcode > uuid`.
Outil de compilation, absent du bundle livré : pas d'exposition en production. À suivre lors
des montées de version d'Expo ; aucune action possible de notre côté aujourd'hui.

---

## 6. Observations informationnelles

- **I1 — `search_path` non figé** sur 4 fonctions (`set_updated_at`, `jour_court`,
  `heure_courte`, `resume_creneau`) — CWE-426. Toutes en `security invoker`, donc sans
  élévation possible, mais le lint Supabase le signalera. Ajouter `set search_path = public`.
- **I2 — `force row level security` n'est activé sur aucune table.** Le propriétaire des
  tables contourne donc la RLS. Sans conséquence tant que le propriétaire reste `postgres`,
  mais à activer si un rôle applicatif devient propriétaire.
- **I3 — La surface la plus sensible reste à écrire** : le webhook de paiement Wave / Orange
  Money. Exigences à tenir : vérification de signature avant toute lecture du corps, clé
  d'idempotence par transaction, montant **recalculé** côté serveur, `acompte_statut` modifié
  uniquement en `service_role`, journalisation des tentatives rejetées. Le schéma est déjà
  prêt pour cela ; c'est le code qui manque.
- **I4 — Limites d'envoi d'e-mails par défaut** (`email_sent = 2`/heure) : à revoir avec le
  vrai SMTP, sous peine de bloquer les réinitialisations de mot de passe en production.
- **I5 — Aucun test automatisé des politiques.** Les règles de sécurité vivent dans la base et
  ne sont vérifiées aujourd'hui que manuellement. Un jeu pgTAP rejouant les scénarios de cet
  audit à chaque migration éviterait une régression silencieuse.
- **I6 — Supabase Storage n'est pas encore utilisé** (aucun bucket défini). Lors de son
  ouverture pour les photos, définir les politiques du bucket en même temps que la première
  ligne de code d'envoi, comme cela a été fait pour les tables.

---

## 7. Plan de correction proposé

| Ordre | Constats | Effort | Effet |
|---|---|---|---|
| 1 — avant la bêta | H2, M1, M6, M7, L7 | une migration (~1 h) | ferme les contrôles d'accès à l'insertion |
| 2 — avant la bêta | H1, M5, L9 | réglages du projet distant | rétablit la valeur de l'e-mail et des mots de passe |
| 3 — avant la bêta | H3, L4, L6 | ~1 h côté application | ferme la fixation de session et l'énumération |
| 4 — avant ouverture publique | M2, M3, M4 | une migration + messages d'interface | protège les données personnelles et la valeur du badge |
| 5 — dette de sécurité | L1, L2, L3, L5, L8, I1, I2 | une migration d'hygiène | principe du moindre privilège |
| 6 — continu | I3, I5 | à intégrer au développement | paiement sûr, non-régression |

### Correctifs déjà éprouvés

Quatre des correctifs proposés ont été appliqués sur la base locale, dans des transactions
annulées ensuite, pour vérifier qu'ils corrigent bien la faille **sans casser l'existant** :

| Correctif | Résultat mesuré |
|---|---|
| H2 — trigger d'insertion | le délai forgé à J-10 est remplacé par « maintenant + 48 h » |
| M1 — politique d'insertion | réservation chez un non vérifié refusée ; chez un vérifié, acceptée |
| M6 — borne de longueur | la description de 2 Mo est rejetée |
| L1 — recherche en `security definer` + révocations | recherche et calendrier répondent toujours pour un visiteur anonyme ; l'appel direct à `occupations_du_jour` est refusé |

---

## 8. Limites de cet audit

- Les tests d'exploitation ont été exécutés sur la **base locale**, qui applique exactement
  les mêmes migrations que le projet distant (`cvqzuwkmphngmutdpule`). Les **réglages
  d'authentification du projet distant** (confirmation d'e-mail, longueur de mot de passe,
  captcha, URL de redirection) se configurent hors migration : ils doivent être vérifiés dans
  le tableau de bord, le `config.toml` local ne les reflète pas nécessairement.
- Aucune Edge Function n'existe à ce jour : le paiement, partie la plus sensible du produit,
  n'a pas pu être audité.
- Pas d'audit dynamique de l'application compilée (analyse du binaire, interception réseau,
  résistance au rooting/jailbreak), ni de test de charge.
- L'audit porte sur le commit `debc43b` ; toute modification ultérieure échappe à ces
  conclusions.
