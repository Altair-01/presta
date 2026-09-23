-- Durcissement issu de l'audit de sécurité du 23/09/2026
-- (docs/audit-securite-2026-09-23.md).
--
-- Fil conducteur : les triggers verrouillaient sérieusement la modification,
-- mais la création laissait passer des colonnes qui appartiennent au serveur.
-- On ferme l'insertion au même niveau que la mise à jour.

-- Une contrainte CHECK n'accepte pas de sous-requête : ces deux fonctions
-- immuables portent la vérification élément par élément.
create or replace function public.photos_de_notre_stockage(urls text[])
returns boolean
language sql
immutable
parallel safe
as $$
  select coalesce(bool_and(
    u ~ '^https://[a-z0-9]+\.supabase\.co/storage/v1/object/public/'
    or u ~ '^http://(127\.0\.0\.1|10\.0\.2\.2):54321/storage/v1/object/public/'
  ), true)
  from unnest(coalesce(urls, '{}'::text[])) u;
$$;

create or replace function public.textes_bornes(valeurs text[], maxi int)
returns boolean
language sql
immutable
parallel safe
as $$
  select coalesce(bool_and(char_length(v) <= maxi), true)
  from unnest(coalesce(valeurs, '{}'::text[])) v;
$$;

-- ---------------------------------------------------------------------------
-- H2 — Le délai de réponse et la trace de signalement appartiennent au serveur.
-- Un client pouvait les fixer à l'insertion et déclencher aussitôt le
-- signalement « ce prestataire ne répond pas ».
-- ---------------------------------------------------------------------------
create or replace function public.reservations_guard_insert()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  -- Les traitements serveur (webhook de paiement, tâches planifiées) gardent la main.
  if auth.role() = 'service_role' or current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  new.reponse_attendue_avant := now() + interval '48 hours';
  new.signalee_sans_reponse_le := null;
  new.created_at := now();
  return new;
end;
$$;

drop trigger if exists reservations_insert_guard on public.reservations;
create trigger reservations_insert_guard
  before insert on public.reservations
  for each row execute function public.reservations_guard_insert();

-- ---------------------------------------------------------------------------
-- M7 — Plafond de demandes en attente par couple client / prestataire.
-- Sans lui, un compte peut noyer un prestataire sous les demandes.
-- ---------------------------------------------------------------------------
create or replace function public.reservations_limiter_demandes()
returns trigger
language plpgsql
-- security invoker : dans une fonction definer, current_user vaut le
-- propriétaire et l'exemption serveur neutraliserait la limite. En invoker,
-- le client ne compte que ses propres demandes — ce sont celles qui comptent.
security invoker
set search_path = public
as $$
declare
  en_cours int;
begin
  -- Pas d'utilisateur d'API (tâche planifiée, webhook) : aucune limite.
  if auth.uid() is null or auth.role() = 'service_role' then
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

drop trigger if exists reservations_limite_demandes on public.reservations;
create trigger reservations_limite_demandes
  before insert on public.reservations
  for each row execute function public.reservations_limiter_demandes();

-- ---------------------------------------------------------------------------
-- M1 — On ne réserve que chez un prestataire publié. La lecture filtrait déjà
-- sur `verifie`, l'insertion l'ignorait.
-- ---------------------------------------------------------------------------
drop policy if exists "reservations_insert_client" on public.reservations;

create policy "reservations_insert_client"
  on public.reservations for insert
  to authenticated
  with check (
    client_id = auth.uid()
    and statut = 'en_attente'
    and acompte_statut = 'non_paye'
    and exists (
      select 1 from public.prestataires p
      where p.id = prestataire_id and p.verifie
    )
  );

-- ---------------------------------------------------------------------------
-- M3 — Le badge vérifié ne survit pas à un changement d'identité de la fiche.
-- ---------------------------------------------------------------------------
create or replace function public.prestataires_revalider_si_identite_change()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if auth.role() = 'service_role' or current_user not in ('authenticated', 'anon')
     or public.is_admin() then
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

-- Le garde-fou historique refuse tout changement de `verifie` venant d'un
-- utilisateur : il doit laisser passer la retombée en vérification décidée
-- ci-dessus, quel que soit l'ordre d'exécution des deux triggers.
create or replace function public.prestataires_prevent_self_verification()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if auth.role() = 'service_role' or current_user not in ('authenticated', 'anon')
     or public.is_admin() then
    return new;
  end if;
  -- Retirer soi-même son badge après un changement d'identité est permis ;
  -- se l'attribuer ou le conserver indûment ne l'est pas.
  if new.verifie is not true
     and (new.nom_entreprise is distinct from old.nom_entreprise
          or new.category_id is distinct from old.category_id
          or new.region      is distinct from old.region) then
    return new;
  end if;
  if new.verifie is distinct from old.verifie
     or new.verifie_at is distinct from old.verifie_at then
    raise exception 'Seule l''équipe Presta peut modifier le badge vérifié';
  end if;
  return new;
end;
$$;

drop trigger if exists prestataires_revalidation on public.prestataires;
create trigger prestataires_revalidation
  before update on public.prestataires
  for each row execute function public.prestataires_revalider_si_identite_change();

-- ---------------------------------------------------------------------------
-- M4 — Les photos ne peuvent pointer que vers notre propre stockage. Une URL
-- arbitraire était chargée par le téléphone de chaque visiteur (traçage).
-- Le motif accepte le projet distant et le stockage local de développement.
-- ---------------------------------------------------------------------------
alter table public.prestataires
  drop constraint if exists prestataires_photos_source;

alter table public.prestataires
  add constraint prestataires_photos_source check (
    array_length(photos, 1) is null
    or (array_length(photos, 1) <= 10 and public.photos_de_notre_stockage(photos))
  );

-- ---------------------------------------------------------------------------
-- M6 — Bornes de longueur côté serveur. Les limites Zod ne protègent que le
-- formulaire : l'API est joignable directement avec la clé publique.
-- ---------------------------------------------------------------------------
alter table public.prestataires
  drop constraint if exists prestataires_nom_len,
  drop constraint if exists prestataires_description_len,
  drop constraint if exists prestataires_zones_len,
  drop constraint if exists prestataires_quartier_len,
  drop constraint if exists prestataires_ville_len;

alter table public.prestataires
  add constraint prestataires_nom_len
    check (char_length(nom_entreprise) between 2 and 120),
  add constraint prestataires_description_len
    check (description is null or char_length(description) <= 2000),
  add constraint prestataires_quartier_len
    check (quartier is null or char_length(quartier) <= 80),
  add constraint prestataires_ville_len
    check (ville is null or char_length(ville) <= 80),
  add constraint prestataires_zones_len
    check (
      array_length(zones_intervention, 1) is null
      or (array_length(zones_intervention, 1) <= 30
          and public.textes_bornes(zones_intervention, 80))
    );

alter table public.avis
  drop constraint if exists avis_commentaire_len;
alter table public.avis
  add constraint avis_commentaire_len
    check (commentaire is null or char_length(commentaire) <= 2000);

alter table public.profils
  drop constraint if exists profils_nom_len;
alter table public.profils
  add constraint profils_nom_len
    check (nom_complet is null or char_length(nom_complet) <= 120);

alter table public.reservations
  drop constraint if exists reservations_message_len;
alter table public.reservations
  add constraint reservations_message_len
    check (message is null or char_length(message) <= 2000);

alter table public.disponibilites
  drop constraint if exists disponibilites_note_len;
alter table public.disponibilites
  add constraint disponibilites_note_len
    check (note is null or char_length(note) <= 280);

-- ---------------------------------------------------------------------------
-- M2 — Le téléphone quitte le profil : la contrepartie d'une réservation
-- pouvait le lire dès la demande, sans confirmation ni paiement. Il vit
-- désormais dans une table à part, lisible par son seul propriétaire.
-- ---------------------------------------------------------------------------
create table if not exists public.profils_contact (
  profil_id uuid primary key references public.profils (id) on delete cascade,
  telephone text check (telephone is null or char_length(telephone) <= 20),
  updated_at timestamptz not null default now()
);

comment on table public.profils_contact is
  'Coordonnées privées : lisibles par leur seul propriétaire, jamais par la contrepartie.';

insert into public.profils_contact (profil_id, telephone)
select id, telephone from public.profils where telephone is not null
on conflict (profil_id) do nothing;

alter table public.profils drop column if exists telephone;

drop trigger if exists profils_contact_set_updated_at on public.profils_contact;
create trigger profils_contact_set_updated_at
  before update on public.profils_contact
  for each row execute function public.set_updated_at();

alter table public.profils_contact enable row level security;

create policy "profils_contact_proprietaire"
  on public.profils_contact for select
  to authenticated
  using (profil_id = auth.uid());

create policy "profils_contact_insert_proprietaire"
  on public.profils_contact for insert
  to authenticated
  with check (profil_id = auth.uid());

create policy "profils_contact_update_proprietaire"
  on public.profils_contact for update
  to authenticated
  using (profil_id = auth.uid())
  with check (profil_id = auth.uid());

grant select, insert, update on public.profils_contact to authenticated;

-- ---------------------------------------------------------------------------
-- L7 — L'insertion d'un profil n'imposait pas le rôle. Inatteignable en
-- pratique (la ligne existe déjà), mais la défense ne doit pas tenir du hasard.
-- ---------------------------------------------------------------------------
drop policy if exists "profils_insert_own" on public.profils;

create policy "profils_insert_own"
  on public.profils for insert
  to authenticated
  with check (id = auth.uid() and role in ('client', 'prestataire'));

-- ---------------------------------------------------------------------------
-- L1 — Les fonctions qui contournent la RLS ne doivent pas être appelables
-- directement. La recherche passe en security definer (elle filtre déjà sur
-- `verifie`), ce qui permet de révoquer ses deux fonctions d'appui.
-- L3 — Au passage, les jokers LIKE du terme recherché sont échappés : « % »
-- renvoyait tout le catalogue.
-- ---------------------------------------------------------------------------
create or replace function public.rechercher_prestataires(
  terme text default null,
  zone text default null,
  region text default null,
  jour date default null,
  budget_max int default null,
  note_min numeric default null,
  dispo_seulement boolean default false,
  limite int default 20
)
returns table (
  id uuid,
  nom_entreprise text,
  quartier text,
  ville text,
  a_partir_de_fcfa integer,
  metier text,
  note_moyenne numeric,
  nb_avis bigint,
  etat_jour text,
  photo text,
  region text
)
language sql
stable
security definer
set search_path = public
as $$
  with criteres as (
    -- Les jokers du motif LIKE sont échappés : ils appartiennent à la requête,
    -- pas à la saisie de l'utilisateur.
    select nullif(replace(replace(replace(public.sans_accent(trim(terme)), '\', '\\'), '%', '\%'), '_', '\_'), '') as t,
           nullif(replace(replace(replace(public.sans_accent(trim(zone)),  '\', '\\'), '%', '\%'), '_', '\_'), '') as z
  ),
  candidats as (
    select p.*, m.label as metier, f.label as famille
    from public.prestataires p
    join public.categories m on m.id = p.category_id
    left join public.categories f on f.id = m.parent_id
    cross join criteres c
    where p.verifie
      and (rechercher_prestataires.region is null or p.region = rechercher_prestataires.region)
      and (c.t is null
           or public.sans_accent(m.label) like '%' || c.t || '%' escape '\'
           or public.sans_accent(f.label) like '%' || c.t || '%' escape '\'
           or public.sans_accent(p.nom_entreprise) like '%' || c.t || '%' escape '\')
      and (c.z is null
           or public.sans_accent(p.quartier) like '%' || c.z || '%' escape '\'
           or public.sans_accent(p.ville) like '%' || c.z || '%' escape '\'
           or exists (select 1 from unnest(p.zones_intervention) zi
                      where public.sans_accent(zi) like '%' || c.z || '%' escape '\'))
  )
  , evalues as (
    select
      k.id, k.nom_entreprise, k.quartier, k.ville, k.a_partir_de_fcfa, k.metier, k.verifie_at,
      k.photos[1] as photo, k.region,
      n.note_moyenne, coalesce(n.nb_avis, 0) as nb_avis,
      case
        when jour is null then null
        when jour < current_date then 'passe'
        when not exists (select 1 from public.ouvertures_du_jour(k.id, jour)) then 'ferme'
        when exists (select 1 from public.occupations_du_jour(k.id, jour) oc
                     where oc.debut = 0 and oc.fin = 1440) then 'pris'
        else 'libre'
      end as etat_jour
    from candidats k
    left join public.prestataires_notes n on n.prestataire_id = k.id
  )
  select e.id, e.nom_entreprise, e.quartier, e.ville, e.a_partir_de_fcfa, e.metier,
         e.note_moyenne, e.nb_avis, e.etat_jour, e.photo, e.region
  from evalues e
  where (budget_max is null or (e.a_partir_de_fcfa is not null and e.a_partir_de_fcfa <= budget_max))
    and (note_min is null or (e.note_moyenne is not null and e.note_moyenne >= note_min))
    and (not coalesce(dispo_seulement, false) or e.etat_jour = 'libre')
  -- Disponibles ce jour-là d'abord, puis les mieux notés.
  order by (e.etat_jour is null or e.etat_jour = 'libre') desc,
           e.note_moyenne desc nulls last,
           e.nb_avis desc,
           e.verifie_at asc
  limit least(greatest(coalesce(limite, 20), 1), 50);
$$;

grant execute on function public.rechercher_prestataires(text, text, text, date, int, numeric, boolean, int)
  to anon, authenticated;

revoke all on function public.ouvertures_du_jour(uuid, date)        from public, anon, authenticated;
revoke all on function public.occupations_du_jour(uuid, date, uuid) from public, anon, authenticated;
revoke all on function public.handle_new_user()                     from public, anon, authenticated;
revoke all on function public.notifier_reservation()                from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- L2 — `fil_ouvert` répondait sur n'importe quelle réservation. La réponse
-- n'a de sens que pour un participant.
-- ---------------------------------------------------------------------------
create or replace function public.fil_ouvert(reservation uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.reservations r
    where r.id = reservation
      and r.statut in ('en_attente', 'confirmee')
      and public.est_participant(reservation)
  );
$$;

revoke all on function public.fil_ouvert(uuid) from anon;

-- ---------------------------------------------------------------------------
-- L5 — La vue publique des avis n'a pas à exposer l'identifiant de la
-- réservation qui les a produits.
-- ---------------------------------------------------------------------------
drop view if exists public.avis_publics;

create view public.avis_publics
with (security_invoker = false) as
select
  a.id,
  a.prestataire_id,
  a.note,
  a.commentaire,
  a.created_at,
  split_part(coalesce(p.nom_complet, ''), ' ', 1) as prenom,
  upper(
    left(split_part(coalesce(p.nom_complet, ''), ' ', 1), 1)
    || left(split_part(coalesce(p.nom_complet, ''), ' ', 2), 1)
  ) as initiales
from public.avis a
join public.profils p on p.id = a.client_id;

comment on view public.avis_publics is
  'Avis avec le prénom et les initiales de leur auteur, pour la fiche prestataire.';

grant select on public.avis_publics to anon, authenticated;

-- ---------------------------------------------------------------------------
-- L8 — Droits accordés sans usage : aucune policy d'écriture n'existe sur le
-- référentiel des catégories, les GRANT ne doivent pas les précéder.
-- ---------------------------------------------------------------------------
revoke insert, update, delete on public.categories from authenticated;

-- ---------------------------------------------------------------------------
-- I1 — `search_path` figé sur les dernières fonctions qui en manquaient.
-- ---------------------------------------------------------------------------
alter function public.set_updated_at()                     set search_path = public;
alter function public.jour_court(date)                     set search_path = public;
alter function public.heure_courte(time)                    set search_path = public;
alter function public.resume_creneau(public.reservations)  set search_path = public;
