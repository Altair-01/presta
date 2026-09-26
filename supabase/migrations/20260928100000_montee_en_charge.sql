-- Montée en charge.
--
-- Ce que la revue a relevé, et ce que cette migration change :
--
-- 1. Messagerie. La liste des conversations lisait tous les messages de
--    l'utilisateur pour en garder le dernier, et le compteur de non-lus
--    comptait sur toute la table (la règle d'accès évaluée ligne à ligne).
--    Surtout, les applications écoutaient la table des messages sans filtre :
--    chaque message de la plateforme réveillait chaque personne connectée.
--    Désormais la conversation porte son activité (dernier message, lecture),
--    tenue par déclencheur ; les applications écoutent leurs seules
--    conversations et lisent un résumé calculé ici.
-- 2. Réservations : lues par pages, dans l'ordre d'un index.
-- 3. Notes : stockées et tenues à jour à chaque avis, au lieu d'être
--    recalculées sur tous les avis à chaque recherche.
-- 4. Recherche : texte de recherche stocké et indexé (trigrammes) ; avec une
--    date, la disponibilité n'est calculée que sur les mieux classés.
-- 5. Index manquants sur des clés étrangères.

create extension if not exists pg_trgm with schema extensions;

-- ─── 5. Index manquants ────────────────────────────────────────────────────
create index if not exists messages_auteur_idx on public.messages (auteur_id);
create index if not exists messages_proposition_idx on public.messages (proposition_id);
create index if not exists messages_non_lus_idx on public.messages (conversation_id) where lu_le is null;
create index if not exists avis_client_idx on public.avis (client_id);
create index if not exists notifications_reservation_idx on public.notifications (reservation_id);
create index if not exists verifications_examinee_par_idx on public.verifications (examinee_par);
create index if not exists favoris_profil_date_idx on public.favoris (profil_id, created_at desc);

-- Les index composés couvrent les anciens (même première colonne).
create index if not exists reservations_client_date_idx on public.reservations (client_id, date_evenement desc, id desc);
create index if not exists reservations_prestataire_date_idx on public.reservations (prestataire_id, date_evenement desc, id desc);
drop index if exists public.reservations_client_id_idx;
drop index if exists public.reservations_prestataire_id_idx;

-- ─── 1. Activité des conversations ─────────────────────────────────────────
alter table public.conversations
  add column if not exists prestataire_profil_id uuid,
  add column if not exists dernier_message_at timestamptz,
  add column if not exists activite_at timestamptz;

update public.conversations c
   set prestataire_profil_id = p.profil_id
  from public.prestataires p
 where p.id = c.prestataire_id and c.prestataire_profil_id is null;

update public.conversations c
   set dernier_message_at = m.dernier, activite_at = m.dernier
  from (select conversation_id, max(created_at) as dernier from public.messages group by 1) m
 where m.conversation_id = c.id;

alter table public.conversations alter column prestataire_profil_id set not null;

create index if not exists conversations_client_activite_idx
  on public.conversations (client_id, dernier_message_at desc);
create index if not exists conversations_prestataire_profil_activite_idx
  on public.conversations (prestataire_profil_id, dernier_message_at desc);

-- Le titulaire de la fiche, recopié : un filtre temps réel ne porte que sur
-- une colonne de la table écoutée.
create or replace function public.conversations_renseigner()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  select p.profil_id into new.prestataire_profil_id
    from public.prestataires p
   where p.id = new.prestataire_id;
  return new;
end;
$$;

drop trigger if exists conversations_renseigner on public.conversations;
create trigger conversations_renseigner
  before insert on public.conversations
  for each row execute function public.conversations_renseigner();

-- Un message écrit : la conversation remonte. Un déclencheur par instruction,
-- pour qu'un envoi groupé ne touche la conversation qu'une fois.
create or replace function public.conversations_activite_ecriture()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.conversations c
     set dernier_message_at = greatest(coalesce(c.dernier_message_at, n.dernier), n.dernier),
         activite_at = now()
    from (select conversation_id, max(created_at) as dernier from nouveaux group by 1) n
   where n.conversation_id = c.id;
  return null;
end;
$$;

-- Des messages lus : la conversation le signale (compteurs des autres
-- appareils de la même personne).
create or replace function public.conversations_activite_lecture()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.conversations c
     set activite_at = now()
   where c.id in (
     select n.conversation_id
       from nouveaux n
       join anciens a on a.id = n.id
      where n.lu_le is distinct from a.lu_le
   );
  return null;
end;
$$;

revoke all on function public.conversations_renseigner() from public, anon, authenticated;
revoke all on function public.conversations_activite_ecriture() from public, anon, authenticated;
revoke all on function public.conversations_activite_lecture() from public, anon, authenticated;

drop trigger if exists messages_activite_ecriture on public.messages;
create trigger messages_activite_ecriture
  after insert on public.messages
  referencing new table as nouveaux
  for each statement execute function public.conversations_activite_ecriture();

drop trigger if exists messages_activite_lecture on public.messages;
create trigger messages_activite_lecture
  after update on public.messages
  referencing old table as anciens new table as nouveaux
  for each statement execute function public.conversations_activite_lecture();

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'conversations'
  ) then
    alter publication supabase_realtime add table public.conversations;
  end if;
end;
$$;

-- Résumé des conversations de la personne connectée, de la plus récemment
-- active à la plus ancienne ; « avant » donne la page suivante.
create or replace function public.mes_conversations(limite integer default 30, avant timestamptz default null)
returns table (
  id uuid,
  created_at timestamptz,
  client_id uuid,
  prestataire_id uuid,
  prestataire_nom text,
  prestataire_profil_id uuid,
  categorie text,
  client_nom text,
  dernier_message_at timestamptz,
  dernier jsonb,
  non_lus integer
)
language sql
stable
security definer
set search_path = public
as $$
  select c.id, c.created_at, c.client_id, c.prestataire_id, p.nom_entreprise, c.prestataire_profil_id,
         cat.label, cl.nom_complet, c.dernier_message_at, d.message, n.nombre
  from (
    select *
      from public.conversations x
     where (x.client_id = auth.uid() or x.prestataire_profil_id = auth.uid())
       and x.dernier_message_at is not null
       and (mes_conversations.avant is null or x.dernier_message_at < mes_conversations.avant)
     order by x.dernier_message_at desc
     limit least(greatest(coalesce(mes_conversations.limite, 30), 1), 100)
  ) c
  join public.prestataires p on p.id = c.prestataire_id
  left join public.categories cat on cat.id = p.category_id
  left join public.profils cl on cl.id = c.client_id
  cross join lateral (
    select to_jsonb(m) as message
      from public.messages m
     where m.conversation_id = c.id
     order by m.created_at desc
     limit 1
  ) d
  cross join lateral (
    select count(*)::integer as nombre
      from public.messages m
     where m.conversation_id = c.id and m.lu_le is null and m.auteur_id <> auth.uid()
  ) n
  order by c.dernier_message_at desc;
$$;

-- Messages non lus adressés à la personne connectée.
create or replace function public.nombre_non_lus()
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select count(*)::integer
    from public.conversations c
    join public.messages m on m.conversation_id = c.id and m.lu_le is null
   where (c.client_id = auth.uid() or c.prestataire_profil_id = auth.uid())
     and m.auteur_id <> auth.uid();
$$;

revoke all on function public.mes_conversations(integer, timestamptz) from public, anon;
revoke all on function public.nombre_non_lus() from public, anon;
grant execute on function public.mes_conversations(integer, timestamptz) to authenticated;
grant execute on function public.nombre_non_lus() to authenticated;

-- ─── 2. Réservations par pages ─────────────────────────────────────────────
-- Les règles d'accès s'appliquent (security invoker) ; le filtre explicite
-- permet au planificateur de partir des index de la personne.
create or replace function public.mes_reservations(
  limite integer default 50, avant_date date default null, avant_id uuid default null
)
returns setof public.reservations
language sql
stable
security invoker
set search_path = public
as $$
  select r.*
    from public.reservations r
   where (r.client_id = auth.uid()
          or r.prestataire_id in (select p.id from public.prestataires p where p.profil_id = auth.uid()))
     and (mes_reservations.avant_date is null
          or (r.date_evenement, r.id) < (mes_reservations.avant_date,
                                        coalesce(mes_reservations.avant_id, 'ffffffff-ffff-ffff-ffff-ffffffffffff'::uuid)))
   order by r.date_evenement desc, r.id desc
   limit least(greatest(coalesce(mes_reservations.limite, 50), 1), 200);
$$;

revoke all on function public.mes_reservations(integer, date, uuid) from public, anon;
grant execute on function public.mes_reservations(integer, date, uuid) to authenticated;

-- ─── 3. Notes stockées ─────────────────────────────────────────────────────
create table if not exists public.prestataires_stats (
  prestataire_id uuid primary key references public.prestataires (id) on delete cascade,
  nb_avis integer not null default 0,
  note_moyenne numeric(2, 1)
);

alter table public.prestataires_stats enable row level security;
drop policy if exists prestataires_stats_lecture on public.prestataires_stats;
create policy prestataires_stats_lecture on public.prestataires_stats
  for select to anon, authenticated using (true);
revoke insert, update, delete, truncate on public.prestataires_stats from anon, authenticated;

create or replace function public.prestataires_stats_calculer(presta uuid)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.prestataires_stats (prestataire_id, nb_avis, note_moyenne)
  select presta, count(a.id), round(avg(a.note), 1)
    from public.avis a
   where a.prestataire_id = presta
  -- Fiche supprimée (suppression en cascade de ses avis) : rien à tenir.
  having exists (select 1 from public.prestataires p where p.id = presta)
  on conflict (prestataire_id) do update
    set nb_avis = excluded.nb_avis, note_moyenne = excluded.note_moyenne;
$$;

create or replace function public.avis_stats()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op in ('INSERT', 'UPDATE') then
    perform public.prestataires_stats_calculer(new.prestataire_id);
  end if;
  if tg_op = 'DELETE' or (tg_op = 'UPDATE' and old.prestataire_id is distinct from new.prestataire_id) then
    perform public.prestataires_stats_calculer(old.prestataire_id);
  end if;
  return null;
end;
$$;

revoke all on function public.prestataires_stats_calculer(uuid) from public, anon, authenticated;
revoke all on function public.avis_stats() from public, anon, authenticated;

drop trigger if exists avis_stats on public.avis;
create trigger avis_stats
  after insert or update or delete on public.avis
  for each row execute function public.avis_stats();

insert into public.prestataires_stats (prestataire_id, nb_avis, note_moyenne)
select p.id, count(a.id), round(avg(a.note), 1)
  from public.prestataires p
  left join public.avis a on a.prestataire_id = p.id
 group by p.id
on conflict (prestataire_id) do update
  set nb_avis = excluded.nb_avis, note_moyenne = excluded.note_moyenne;

-- Même vue, mêmes colonnes : les versions installées des applications la lisent.
create or replace view public.prestataires_notes
with (security_invoker = true)
as
select p.id as prestataire_id,
       coalesce(s.nb_avis, 0)::bigint as nb_avis,
       s.note_moyenne::numeric as note_moyenne
  from public.prestataires p
  left join public.prestataires_stats s on s.prestataire_id = p.id;

-- ─── 4. Recherche indexée ──────────────────────────────────────────────────
alter table public.prestataires
  add column if not exists recherche_texte text,
  add column if not exists recherche_zone text;

-- Recalculé à chaque écriture : la fiche ne peut pas y mettre autre chose que
-- ses propres champs. « | » sépare les champs, pour qu'un terme ne se lise
-- pas à cheval sur deux.
create or replace function public.prestataires_indexer_recherche()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  metier text;
  famille text;
begin
  select m.label, f.label into metier, famille
    from public.categories m
    left join public.categories f on f.id = m.parent_id
   where m.id = new.category_id;
  new.recherche_texte := public.sans_accent(concat_ws(' | ', new.nom_entreprise, metier, famille));
  new.recherche_zone := public.sans_accent(
    concat_ws(' | ', new.quartier, new.ville, nullif(array_to_string(new.zones_intervention, ' | '), '')));
  return new;
end;
$$;

revoke all on function public.prestataires_indexer_recherche() from public, anon, authenticated;

drop trigger if exists prestataires_recherche on public.prestataires;
create trigger prestataires_recherche
  before insert or update on public.prestataires
  for each row execute function public.prestataires_indexer_recherche();

-- Remplissage initial sans toucher à la date de mise à jour des fiches.
alter table public.prestataires disable trigger prestataires_set_updated_at;
update public.prestataires set recherche_texte = null;
alter table public.prestataires enable trigger prestataires_set_updated_at;

-- Un métier renommé ou déplacé : ses fiches se réindexent.
create or replace function public.categories_reindexer()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.prestataires p
     set recherche_texte = null
   where p.category_id = new.id
      or p.category_id in (select c.id from public.categories c where c.parent_id = new.id);
  return null;
end;
$$;

revoke all on function public.categories_reindexer() from public, anon, authenticated;

drop trigger if exists categories_recherche on public.categories;
create trigger categories_recherche
  after update of label, parent_id on public.categories
  for each row execute function public.categories_reindexer();

create index if not exists prestataires_recherche_texte_trgm
  on public.prestataires using gin (recherche_texte extensions.gin_trgm_ops) where verifie;
create index if not exists prestataires_recherche_zone_trgm
  on public.prestataires using gin (recherche_zone extensions.gin_trgm_ops) where verifie;
create index if not exists prestataires_stats_classement_idx
  on public.prestataires_stats (note_moyenne desc nulls last, nb_avis desc);

create or replace function public.rechercher_prestataires(
  terme text default null, zone text default null, region text default null, jour date default null,
  budget_max integer default null, note_min numeric default null, dispo_seulement boolean default false,
  limite integer default 20, urgence boolean default false
)
returns table (id uuid, nom_entreprise text, quartier text, ville text, a_partir_de_fcfa integer, metier text,
               note_moyenne numeric, nb_avis bigint, etat_jour text, photo text, region text)
language sql
stable
security definer
set search_path = public
as $$
  with criteres as (
    -- Les jokers du motif LIKE sont échappés : ils appartiennent à la requête,
    -- pas à la saisie de l'utilisateur.
    select nullif(replace(replace(replace(public.sans_accent(trim(rechercher_prestataires.terme)), '\', '\\'), '%', '\%'), '_', '\_'), '') as t,
           nullif(replace(replace(replace(public.sans_accent(trim(rechercher_prestataires.zone)),  '\', '\\'), '%', '\%'), '_', '\_'), '') as z
  ),
  candidats as (
    select p.id, p.nom_entreprise, p.quartier, p.ville, p.a_partir_de_fcfa, p.verifie_at,
           p.photos[1] as photo, p.region, m.label as metier,
           s.note_moyenne::numeric as note_moyenne, coalesce(s.nb_avis, 0)::bigint as nb_avis
    from public.prestataires p
    join public.categories m on m.id = p.category_id
    left join public.prestataires_stats s on s.prestataire_id = p.id
    cross join criteres c
    where p.verifie
      and (rechercher_prestataires.region is null or p.region = rechercher_prestataires.region)
      and (c.t is null or p.recherche_texte like '%' || c.t || '%' escape '\')
      and (c.z is null or p.recherche_zone like '%' || c.z || '%' escape '\')
      -- « C'est urgent » : seuls ceux qui interviennent en urgence.
      and (not coalesce(rechercher_prestataires.urgence, false)
           or exists (select 1 from public.prestations pr
                      where pr.prestataire_id = p.id and pr.actif and pr.accepte_urgence))
      and (rechercher_prestataires.budget_max is null
           or (p.a_partir_de_fcfa is not null and p.a_partir_de_fcfa <= rechercher_prestataires.budget_max))
      and (rechercher_prestataires.note_min is null
           or (s.note_moyenne is not null and s.note_moyenne >= rechercher_prestataires.note_min))
    order by s.note_moyenne desc nulls last, coalesce(s.nb_avis, 0) desc, p.verifie_at asc
    -- Sans date, cet ordre est l'ordre final : la page suffit. Avec une date,
    -- la disponibilité se calcule sur les 300 mieux classés, pas sur tous.
    limit case when rechercher_prestataires.jour is null
               then least(greatest(coalesce(rechercher_prestataires.limite, 20), 1), 50)
               else 300 end
  ),
  evalues as (
    select k.*,
      case
        when rechercher_prestataires.jour is null then null
        when rechercher_prestataires.jour < current_date then 'passe'
        when not exists (select 1 from public.ouvertures_du_jour(k.id, rechercher_prestataires.jour)) then 'ferme'
        when exists (select 1 from public.saturations_du_jour(k.id, rechercher_prestataires.jour) s
                     where s.debut = 0 and s.fin = 1440) then 'pris'
        else 'libre'
      end as etat_jour
    from candidats k
  )
  select e.id, e.nom_entreprise, e.quartier, e.ville, e.a_partir_de_fcfa, e.metier,
         e.note_moyenne, e.nb_avis, e.etat_jour, e.photo, e.region
  from evalues e
  where (not coalesce(rechercher_prestataires.dispo_seulement, false) or e.etat_jour = 'libre')
  -- Disponibles ce jour-là d'abord, puis les mieux notés.
  order by (e.etat_jour is null or e.etat_jour = 'libre') desc,
           e.note_moyenne desc nulls last,
           e.nb_avis desc,
           e.verifie_at asc
  limit least(greatest(coalesce(rechercher_prestataires.limite, 20), 1), 50);
$$;
