-- Espace administrateur — lot 2 : signalements et modération, avis, catalogue,
-- zones, supervision des notifications.
--
-- Règles tenues :
--   - un signalement porte sur UNE cible (fiche, avis, message, profil) ; pour
--     un message, seul ce message est conservé (extrait), pas la conversation :
--     l'équipe ne lit jamais une conversation entière ;
--   - un avis n'est jamais modifié par l'équipe : il est masqué (ou restauré),
--     avec un motif, et la trace reste au journal ;
--   - désactiver un métier ou une région le retire des applications par les
--     règles d'accès : les versions installées suivent sans mise à jour.

-- Les règles de lecture publiques (avis, régions) consultent la permission de
-- l'équipe : un visiteur doit pouvoir l'évaluer (réponse : non), sinon Postgres
-- refuse toute la requête.
grant execute on function public.a_la_permission(text) to anon;

-- ─── Activation des métiers et des régions ─────────────────────────────────
alter table public.categories add column if not exists actif boolean not null default true;
alter table public.regions add column if not exists actif boolean not null default true;

drop policy if exists categories_select_authenticated on public.categories;
drop policy if exists categories_select_anon on public.categories;
create policy categories_select_authenticated on public.categories
  for select to authenticated using (actif or public.a_la_permission('catalog.read'));
create policy categories_select_anon on public.categories
  for select to anon using (actif);

drop policy if exists regions_lecture_publique on public.regions;
create policy regions_lecture_publique on public.regions
  for select to anon, authenticated using (actif or public.a_la_permission('catalog.read'));

-- ─── Avis masqués ──────────────────────────────────────────────────────────
alter table public.avis
  add column if not exists masque_le timestamptz,
  add column if not exists masque_par uuid,
  add column if not exists masque_motif text check (masque_motif is null or char_length(masque_motif) <= 1000);

create or replace function public.avis_moderation_serveur()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if (new.masque_le is distinct from old.masque_le
      or new.masque_par is distinct from old.masque_par
      or new.masque_motif is distinct from old.masque_motif)
     and current_user in ('authenticated', 'anon') then
    raise exception 'Modération réservée à l''équipe' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists avis_moderation_serveur on public.avis;
create trigger avis_moderation_serveur
  before update on public.avis
  for each row execute function public.avis_moderation_serveur();

-- Un avis masqué ne se lit plus, sauf par son auteur et l'équipe.
drop policy if exists avis_select_tous on public.avis;
create policy avis_select_tous on public.avis
  for select to anon, authenticated
  using (masque_le is null or client_id = auth.uid() or public.a_la_permission('reviews.read'));

create or replace view public.avis_publics
with (security_invoker = true)
as
select a.id,
       a.prestataire_id,
       a.note,
       a.commentaire,
       a.created_at,
       s.prenom,
       s.initiales
  from public.avis a
 cross join lateral public.signature_avis(a.id) s
 where a.masque_le is null;

-- Les notes ne comptent que les avis visibles.
create or replace function public.prestataires_stats_calculer(presta uuid)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.prestataires_stats (prestataire_id, nb_avis, note_moyenne)
  select presta, count(a.id), round(avg(a.note), 1)
    from public.avis a
   where a.prestataire_id = presta and a.masque_le is null
  having exists (select 1 from public.prestataires p where p.id = presta)
  on conflict (prestataire_id) do update
    set nb_avis = excluded.nb_avis, note_moyenne = excluded.note_moyenne;
$$;

-- ─── Recherche : métiers et régions désactivés exclus ──────────────────────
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
    select nullif(replace(replace(replace(public.sans_accent(trim(rechercher_prestataires.terme)), '\', '\\'), '%', '\%'), '_', '\_'), '') as t,
           nullif(replace(replace(replace(public.sans_accent(trim(rechercher_prestataires.zone)),  '\', '\\'), '%', '\%'), '_', '\_'), '') as z
  ),
  candidats as (
    select p.id, p.nom_entreprise, p.quartier, p.ville, p.a_partir_de_fcfa, p.verifie_at,
           p.photos[1] as photo, p.region, m.label as metier,
           s.note_moyenne::numeric as note_moyenne, coalesce(s.nb_avis, 0)::bigint as nb_avis
    from public.prestataires p
    join public.profils titulaire on titulaire.id = p.profil_id and titulaire.statut_compte = 'actif'
    join public.categories m on m.id = p.category_id and m.actif
    left join public.categories fam on fam.id = m.parent_id
    left join public.regions rg on rg.code = p.region
    left join public.prestataires_stats s on s.prestataire_id = p.id
    cross join criteres c
    where p.verifie
      and coalesce(fam.actif, true)
      and coalesce(rg.actif, true)
      and (rechercher_prestataires.region is null or p.region = rechercher_prestataires.region)
      and (c.t is null or p.recherche_texte like '%' || c.t || '%' escape '\')
      and (c.z is null or p.recherche_zone like '%' || c.z || '%' escape '\')
      and (not coalesce(rechercher_prestataires.urgence, false)
           or exists (select 1 from public.prestations pr
                      where pr.prestataire_id = p.id and pr.actif and pr.accepte_urgence))
      and (rechercher_prestataires.budget_max is null
           or (p.a_partir_de_fcfa is not null and p.a_partir_de_fcfa <= rechercher_prestataires.budget_max))
      and (rechercher_prestataires.note_min is null
           or (s.note_moyenne is not null and s.note_moyenne >= rechercher_prestataires.note_min))
    order by s.note_moyenne desc nulls last, coalesce(s.nb_avis, 0) desc, p.verifie_at asc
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
  order by (e.etat_jour is null or e.etat_jour = 'libre') desc,
           e.note_moyenne desc nulls last,
           e.nb_avis desc,
           e.verifie_at asc
  limit least(greatest(coalesce(rechercher_prestataires.limite, 20), 1), 50);
$$;

-- ─── Signalements ──────────────────────────────────────────────────────────
create table public.signalements (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  auteur_id uuid references public.profils (id) on delete set null,
  cible_type text not null check (cible_type in ('prestataire', 'avis', 'message', 'profil')),
  cible_id uuid not null,
  -- La personne visée, pour relier les signalements et agir sur le compte.
  cible_profil_id uuid references public.profils (id) on delete set null,
  motif text not null check (motif in ('arnaque', 'harcelement', 'contenu_inapproprie', 'faux_profil', 'spam', 'autre')),
  details text check (details is null or char_length(details) <= 2000),
  -- Ce qui a été signalé, figé au moment du signalement (le message seul).
  extrait text check (extrait is null or char_length(extrait) <= 2000),
  gravite text not null default 'moyenne' check (gravite in ('faible', 'moyenne', 'haute', 'critique')),
  statut text not null default 'ouvert' check (statut in ('ouvert', 'en_cours', 'traite', 'rejete')),
  decision text check (decision is null or char_length(decision) <= 1000),
  traite_par uuid,
  traite_le timestamptz
);

create index signalements_file_idx on public.signalements (statut, gravite, created_at);
create index signalements_cible_idx on public.signalements (cible_type, cible_id);
create index signalements_cible_profil_idx on public.signalements (cible_profil_id);
create index signalements_auteur_idx on public.signalements (auteur_id, created_at desc);

alter table public.signalements enable row level security;
revoke all on public.signalements from anon, authenticated;

/**
 * Signaler une fiche, un avis, un message ou une personne. La personne doit
 * pouvoir voir ce qu'elle signale (un message : seulement dans ses propres
 * conversations). Idempotent tant que le signalement est ouvert ; 20 par jour.
 */
create or replace function public.signaler(cible_type text, cible_id uuid, motif text, details text default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  moi uuid := auth.uid();
  visee uuid;
  texte text;
  existant uuid;
begin
  if moi is null then
    raise exception 'Connexion requise' using errcode = '42501', hint = 'connexion_requise';
  end if;
  if signaler.motif not in ('arnaque', 'harcelement', 'contenu_inapproprie', 'faux_profil', 'spam', 'autre') then
    raise exception 'Motif inconnu' using errcode = 'P0001', hint = 'motif_inconnu';
  end if;

  if signaler.cible_type = 'prestataire' then
    select f.profil_id, f.nom_entreprise into visee, texte
      from public.prestataires f where f.id = signaler.cible_id and f.verifie;
  elsif signaler.cible_type = 'avis' then
    select a.client_id, format('%s/5 — %s', a.note, coalesce(a.commentaire, '')) into visee, texte
      from public.avis a where a.id = signaler.cible_id and a.masque_le is null;
  elsif signaler.cible_type = 'message' then
    select m.auteur_id,
           case when m.type = 'media' then '[' || coalesce(m.media_type, 'pièce jointe') || ']' else left(m.contenu, 2000) end
      into visee, texte
      from public.messages m
     where m.id = signaler.cible_id and public.participe_conversation(m.conversation_id);
  elsif signaler.cible_type = 'profil' then
    if public.est_contrepartie(signaler.cible_id) then
      select p.id, p.nom_complet into visee, texte from public.profils p where p.id = signaler.cible_id;
    end if;
  else
    raise exception 'Type inconnu' using errcode = 'P0001', hint = 'type_inconnu';
  end if;

  if visee is null then
    raise exception 'Introuvable' using errcode = 'P0002', hint = 'introuvable';
  end if;
  if visee = moi then
    raise exception 'Impossible de se signaler soi-même' using errcode = 'P0001', hint = 'soi_meme';
  end if;

  select s.id into existant from public.signalements s
   where s.auteur_id = moi and s.cible_type = signaler.cible_type and s.cible_id = signaler.cible_id
     and s.statut in ('ouvert', 'en_cours');
  if existant is not null then
    return existant;
  end if;
  if (select count(*) from public.signalements s where s.auteur_id = moi and s.created_at > now() - interval '1 day') >= 20 then
    raise exception 'Trop de signalements' using errcode = 'P0001', hint = 'trop_de_signalements';
  end if;

  insert into public.signalements (auteur_id, cible_type, cible_id, cible_profil_id, motif, details, extrait, gravite)
  values (moi, signaler.cible_type, signaler.cible_id, visee, signaler.motif,
          nullif(left(btrim(coalesce(details, '')), 2000), ''), left(texte, 2000),
          case when signaler.motif in ('arnaque', 'harcelement') then 'haute' else 'moyenne' end)
  returning id into existant;
  return existant;
end;
$$;

revoke all on function public.signaler(text, uuid, text, text) from public, anon;
grant execute on function public.signaler(text, uuid, text, text) to authenticated;

-- ─── Envois de notifications push : journal ────────────────────────────────
create table public.envois_push (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  destinataire_id uuid references public.profils (id) on delete cascade,
  origine text not null check (origine in ('notification', 'message', 'systeme')),
  -- Titre seulement pour les envois système et les notifications ; rien du
  -- contenu d'un message.
  titre text,
  nb_appareils integer not null,
  requete_id bigint,
  statut text not null default 'envoye' check (statut in ('envoye', 'accepte', 'partiel', 'erreur', 'inconnu')),
  code_http integer,
  tickets_ok integer,
  tickets_erreur integer,
  erreur text,
  verifie_le timestamptz
);

create index envois_push_date_idx on public.envois_push (created_at desc);
create index envois_push_suivi_idx on public.envois_push (statut, created_at) where statut = 'envoye';
alter table public.envois_push enable row level security;
revoke all on public.envois_push from anon, authenticated;

/** Envoi vers Expo, noté au journal des envois. */
create or replace function public.envoyer_expo(destinataire uuid, origine text, titre text, envois jsonb)
returns void
language plpgsql
security definer
set search_path = public, net
as $$
declare
  requete bigint;
begin
  if envois is null or jsonb_array_length(envois) = 0 then
    return;
  end if;
  requete := net.http_post(
    url := 'https://exp.host/--/api/v2/push/send',
    body := envois,
    headers := jsonb_build_object('Content-Type', 'application/json', 'Accept', 'application/json')
  );
  insert into public.envois_push (destinataire_id, origine, titre, nb_appareils, requete_id)
  values (destinataire, origine, left(titre, 200), jsonb_array_length(envois), requete);
end;
$$;

revoke all on function public.envoyer_expo(uuid, text, text, jsonb) from public, anon, authenticated;

create or replace function public.pousser(destinataire uuid, titre text, corps text, donnees jsonb default '{}'::jsonb)
returns void
language plpgsql
security definer
set search_path = public, net
as $$
declare
  envois jsonb;
begin
  select jsonb_agg(jsonb_build_object('to', a.jeton, 'title', titre, 'body', corps, 'sound', 'default', 'data', donnees))
    into envois
    from public.appareils a
   where a.profil_id = destinataire;
  perform public.envoyer_expo(destinataire, 'systeme', titre, envois);
end;
$$;

create or replace function public.envoyer_push()
returns trigger
language plpgsql
security definer
set search_path = public, net
as $$
declare
  messages jsonb;
begin
  select jsonb_agg(jsonb_build_object(
           'to', a.jeton,
           'title', new.titre,
           'body', new.corps,
           'sound', 'default',
           -- Lu par l'application au toucher, pour ouvrir le bon écran.
           'data', jsonb_build_object('type', new.type, 'reservation_id', new.reservation_id)
         ))
    into messages
    from public.appareils a
   where a.profil_id = new.destinataire_id;
  -- Sans appareil, la notification reste consultable dans l'app, c'est tout.
  perform public.envoyer_expo(new.destinataire_id, 'notification', new.titre, messages);
  return new;
end;
$$;

create or replace function public.pousser_message()
returns trigger
language plpgsql
security definer
set search_path = public, net
as $$
declare
  conv record;
  destinataire uuid;
  expediteur text;
  corps text;
  envois jsonb;
begin
  -- La carte de demande a déjà sa notification.
  if new.type = 'demande' then
    return new;
  end if;

  select c.client_id, p.profil_id as prestataire_profil, p.nom_entreprise
    into conv
    from public.conversations c
    join public.prestataires p on p.id = c.prestataire_id
   where c.id = new.conversation_id;

  if new.auteur_id = conv.client_id then
    destinataire := conv.prestataire_profil;
    select coalesce(nullif(btrim(nom_complet), ''), 'Un client') into expediteur
      from public.profils where id = new.auteur_id;
  else
    destinataire := conv.client_id;
    expediteur := conv.nom_entreprise;
  end if;

  if exists (
    select 1 from public.messages
     where conversation_id = new.conversation_id
       and auteur_id = new.auteur_id
       and lu_le is null
       and id <> new.id
  ) then
    return new;
  end if;

  corps := case
    when new.type = 'media' and new.media_type = 'video' then 'Vidéo'
    when new.type = 'media' then 'Photo'
    else left(new.contenu, 140)
  end;

  select jsonb_agg(jsonb_build_object(
           'to', a.jeton,
           'title', expediteur,
           'body', corps,
           'sound', 'default',
           'data', jsonb_build_object(
             'type', 'message',
             'conversation_id', new.conversation_id,
             'reservation_id', new.reservation_id)
         ))
    into envois
    from public.appareils a
   where a.profil_id = destinataire;

  -- Au journal des envois : ni l'expéditeur, ni le texte.
  perform public.envoyer_expo(destinataire, 'message', null, envois);
  return new;
end;
$$;

/**
 * Relève les réponses d'Expo (conservées quelques heures par pg_net) et les
 * reporte au journal des envois : accepté, partiel, erreur. Au-delà d'une
 * heure sans réponse : inconnu.
 */
create or replace function public.suivre_envois_push()
returns integer
language plpgsql
security definer
set search_path = public, net
as $$
declare
  nb integer := 0;
  e record;
  ok integer;
  ko integer;
  message text;
begin
  for e in
    select ep.id, r.status_code, r.content, r.error_msg, r.timed_out
      from public.envois_push ep
      join net._http_response r on r.id = ep.requete_id
     where ep.statut = 'envoye'
  loop
    ok := null; ko := null; message := null;
    begin
      select count(*) filter (where t ->> 'status' = 'ok'),
             count(*) filter (where t ->> 'status' = 'error'),
             max(coalesce(t -> 'details' ->> 'error', t ->> 'message')) filter (where t ->> 'status' = 'error')
        into ok, ko, message
        from jsonb_array_elements((e.content::jsonb) -> 'data') t;
    exception when others then
      message := left(e.content, 200);
    end;
    update public.envois_push
       set code_http = e.status_code,
           tickets_ok = ok,
           tickets_erreur = ko,
           erreur = left(coalesce(e.error_msg, case when e.timed_out then 'délai dépassé' end, message), 300),
           statut = case
                      when e.status_code is null or e.status_code >= 400 or e.timed_out then 'erreur'
                      when coalesce(ko, 0) > 0 and coalesce(ok, 0) > 0 then 'partiel'
                      when coalesce(ko, 0) > 0 then 'erreur'
                      else 'accepte'
                    end,
           verifie_le = now()
     where id = e.id;
    nb := nb + 1;
  end loop;
  update public.envois_push set statut = 'inconnu', verifie_le = now()
   where statut = 'envoye' and created_at < now() - interval '1 hour';
  return nb;
end;
$$;

revoke all on function public.suivre_envois_push() from public, anon, authenticated;

do $$
begin
  if not exists (select 1 from cron.job where jobname = 'suivre-envois-push') then
    perform cron.schedule('suivre-envois-push', '*/5 * * * *', 'select public.suivre_envois_push()');
  end if;
end;
$$;

-- ─── Tableau de bord et actions requises : signalements ────────────────────
create or replace function public.admin_actions_requises()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  res jsonb := '[]'::jsonb;
begin
  if not public.is_admin() then
    raise exception 'Permission refusée' using errcode = '42501', hint = 'permission_refusee';
  end if;
  if public.a_la_permission('moderation.read') then
    res := res || jsonb_build_object('cle', 'signalements_urgents', 'gravite', 'haute',
      'nombre', (select count(*) from public.signalements where statut in ('ouvert', 'en_cours') and gravite in ('haute', 'critique')),
      'plus_ancien', (select min(created_at) from public.signalements where statut in ('ouvert', 'en_cours') and gravite in ('haute', 'critique')));
    res := res || jsonb_build_object('cle', 'signalements', 'gravite', 'moyenne',
      'nombre', (select count(*) from public.signalements where statut in ('ouvert', 'en_cours') and gravite in ('faible', 'moyenne')),
      'plus_ancien', (select min(created_at) from public.signalements where statut in ('ouvert', 'en_cours') and gravite in ('faible', 'moyenne')));
  end if;
  if public.a_la_permission('providers.read') then
    res := res || jsonb_build_object('cle', 'dossiers_a_examiner', 'gravite', 'moyenne',
      'nombre', (select count(*) from public.verifications where statut = 'soumise'),
      'plus_ancien', (select min(soumise_le) from public.verifications where statut = 'soumise'));
  end if;
  if public.a_la_permission('bookings.read') then
    res := res || jsonb_build_object('cle', 'demandes_sans_reponse', 'gravite', 'haute',
      'nombre', (select count(*) from public.reservations
                  where statut = 'en_attente' and signalee_sans_reponse_le is not null),
      'plus_ancien', (select min(signalee_sans_reponse_le) from public.reservations
                       where statut = 'en_attente' and signalee_sans_reponse_le is not null));
  end if;
  if public.a_la_permission('notifications.read') then
    res := res || jsonb_build_object('cle', 'push_en_erreur', 'gravite', 'faible',
      'nombre', (select count(*) from public.envois_push where statut in ('erreur', 'partiel') and created_at > now() - interval '24 hours'),
      'plus_ancien', (select min(created_at) from public.envois_push where statut in ('erreur', 'partiel') and created_at > now() - interval '24 hours'));
  end if;
  if public.a_la_permission('users.read') then
    res := res || jsonb_build_object('cle', 'comptes_sanctionnes', 'gravite', 'faible',
      'nombre', (select count(*) from public.profils where statut_compte <> 'actif'),
      'plus_ancien', (select min(statut_depuis) from public.profils where statut_compte <> 'actif'));
  end if;
  return res;
end;
$$;

/** Indicateurs du lot 2, ajoutés au tableau de bord. */
create or replace function public.admin_indicateurs_contenu(du date, au date)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  perform public.exiger('dashboard.read');
  return jsonb_build_object(
    'signalements_ouverts', (select count(*) from public.signalements where statut in ('ouvert', 'en_cours')),
    'signalements_periode', (select count(*) from public.signalements where created_at >= du and created_at < au + 1),
    'avis_masques', (select count(*) from public.avis where masque_le is not null)
  );
end;
$$;

-- ─── Modération : signalements ─────────────────────────────────────────────
/** Libellé lisible de la cible, sans rien exposer au-delà du signalement. */
create or replace function public.libelle_cible(cible_type text, cible_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case cible_type
    when 'prestataire' then (select nom_entreprise from public.prestataires where id = cible_id)
    when 'avis' then (select 'Avis sur ' || f.nom_entreprise from public.avis a join public.prestataires f on f.id = a.prestataire_id where a.id = cible_id)
    when 'message' then 'Message'
    when 'profil' then (select nom_complet from public.profils where id = cible_id)
  end;
$$;
revoke all on function public.libelle_cible(text, uuid) from public, anon, authenticated;

create or replace function public.admin_signalements(
  filtre_statut text default 'actifs', gravite text default null, filtre_type text default null,
  page integer default 1, taille integer default 25
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  t integer := least(greatest(coalesce(taille, 25), 1), 100);
  n integer := greatest(coalesce(page, 1), 1);
  res jsonb;
begin
  perform public.exiger('moderation.read');
  with base as (
    select s.*
      from public.signalements s
     where (filtre_statut is null or (filtre_statut = 'actifs' and s.statut in ('ouvert', 'en_cours'))
            or s.statut = filtre_statut)
       and (admin_signalements.gravite is null or s.gravite = admin_signalements.gravite)
       and (filtre_type is null or s.cible_type = filtre_type)
  ),
  rangs as (
    select b.*, row_number() over (order by
             array_position(array['critique', 'haute', 'moyenne', 'faible'], b.gravite),
             b.created_at asc, b.id) as rang
      from base b
  )
  select jsonb_build_object('total', (select count(*) from base), 'page', n, 'taille', t,
    'lignes', coalesce(jsonb_agg(jsonb_build_object(
      'id', x.id, 'cree_le', x.created_at, 'cible_type', x.cible_type, 'cible_id', x.cible_id,
      'cible', public.libelle_cible(x.cible_type, x.cible_id),
      'cible_profil_id', x.cible_profil_id, 'cible_profil', vp.nom_complet, 'cible_profil_statut', vp.statut_compte,
      'motif', x.motif, 'gravite', x.gravite, 'statut', x.statut, 'auteur', a.nom_complet,
      'meme_cible', (select count(*) from public.signalements o where o.cible_type = x.cible_type and o.cible_id = x.cible_id)
    ) order by x.rang), '[]'::jsonb))
  into res
  from rangs x
  left join public.profils a on a.id = x.auteur_id
  left join public.profils vp on vp.id = x.cible_profil_id
  where x.rang > (n - 1) * t and x.rang <= n * t;
  return res;
end;
$$;

/** Détail d'un signalement ; l'ouverture est journalisée (l'extrait peut être un message privé). */
create or replace function public.admin_signalement(signalement uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  s public.signalements;
  res jsonb;
begin
  perform public.exiger('moderation.read');
  select * into s from public.signalements where id = signalement;
  if not found then
    raise exception 'Introuvable' using errcode = 'P0002', hint = 'introuvable';
  end if;
  perform public.journaliser('signalement.consulter', 'signalement', s.id::text);
  select jsonb_build_object(
    'signalement', to_jsonb(s) || jsonb_build_object('cible', public.libelle_cible(s.cible_type, s.cible_id)),
    'auteur', (select jsonb_build_object('id', p.id, 'nom', p.nom_complet) from public.profils p where p.id = s.auteur_id),
    'cible_profil', (select jsonb_build_object('id', p.id, 'nom', p.nom_complet, 'statut', p.statut_compte, 'role', p.role,
                              'fiche', (select f.id from public.prestataires f where f.profil_id = p.id))
                       from public.profils p where p.id = s.cible_profil_id),
    'traite_par', (select nom_complet from public.profils where id = s.traite_par),
    'avis', case when s.cible_type = 'avis' then (select jsonb_build_object('id', a.id, 'note', a.note, 'masque', a.masque_le is not null,
                                                            'prestataire_id', a.prestataire_id)
                                                     from public.avis a where a.id = s.cible_id) end,
    'autres', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'cree_le', o.created_at, 'motif', o.motif,
                                           'statut', o.statut) order by o.created_at desc)
                          from public.signalements o
                         where o.id <> s.id
                           and ((o.cible_type = s.cible_type and o.cible_id = s.cible_id)
                                or (s.cible_profil_id is not null and o.cible_profil_id = s.cible_profil_id))), '[]'::jsonb),
    'journal', coalesce((select jsonb_agg(jsonb_build_object('id', j.id, 'le', j.created_at, 'action', j.action,
                                            'acteur', ac.nom_complet, 'raison', j.raison, 'resultat', j.resultat)
                                          order by j.created_at desc)
                           from public.journal_admin j left join public.profils ac on ac.id = j.acteur_id
                          where j.ressource = 'signalement' and j.ressource_id = s.id::text
                            and j.action <> 'signalement.consulter'), '[]'::jsonb)
  ) into res;
  return res;
end;
$$;

create or replace function public.admin_traiter_signalement(signalement uuid, statut text, decision text default null,
                                                            gravite text default null, toute_la_cible boolean default false)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  s public.signalements;
  texte_decision text := nullif(left(btrim(coalesce(decision, '')), 1000), '');
begin
  perform public.exiger('moderation.manage');
  select * into s from public.signalements where id = signalement for update;
  if not found then
    raise exception 'Introuvable' using errcode = 'P0002', hint = 'introuvable';
  end if;
  if admin_traiter_signalement.statut not in ('ouvert', 'en_cours', 'traite', 'rejete') then
    raise exception 'Statut invalide' using errcode = 'P0001', hint = 'statut_invalide';
  end if;
  if admin_traiter_signalement.gravite is not null
     and admin_traiter_signalement.gravite not in ('faible', 'moyenne', 'haute', 'critique') then
    raise exception 'Gravité invalide' using errcode = 'P0001', hint = 'statut_invalide';
  end if;
  if admin_traiter_signalement.statut in ('traite', 'rejete') and (texte_decision is null or char_length(texte_decision) < 5) then
    raise exception 'Décision requise' using errcode = 'P0001', hint = 'raison_requise';
  end if;

  update public.signalements o
     set statut = admin_traiter_signalement.statut,
         gravite = coalesce(admin_traiter_signalement.gravite, o.gravite),
         decision = coalesce(texte_decision, o.decision),
         traite_par = case when admin_traiter_signalement.statut in ('traite', 'rejete') then auth.uid() else o.traite_par end,
         traite_le = case when admin_traiter_signalement.statut in ('traite', 'rejete') then now() else o.traite_le end
   where o.id = s.id
      or (toute_la_cible and o.cible_type = s.cible_type and o.cible_id = s.cible_id and o.statut in ('ouvert', 'en_cours'));

  perform public.journaliser('signalement.' || admin_traiter_signalement.statut, 'signalement', s.id::text,
    jsonb_build_object('statut', s.statut, 'gravite', s.gravite),
    jsonb_build_object('statut', admin_traiter_signalement.statut,
                       'gravite', coalesce(admin_traiter_signalement.gravite, s.gravite),
                       'toute_la_cible', toute_la_cible),
    texte_decision);
end;
$$;

-- ─── Avis ──────────────────────────────────────────────────────────────────
create or replace function public.admin_avis(
  recherche text default null, note integer default null, filtre_statut text default null,
  prestataire uuid default null, signales boolean default false, page integer default 1, taille integer default 25
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  t integer := least(greatest(coalesce(taille, 25), 1), 100);
  n integer := greatest(coalesce(page, 1), 1);
  motif text := public.motif_contient(recherche);
  res jsonb;
begin
  perform public.exiger('reviews.read');
  with base as (
    select a.id, a.note, a.commentaire, a.created_at, a.reservation_id, a.masque_le, a.masque_motif,
           a.client_id, c.nom_complet as auteur, a.prestataire_id, f.nom_entreprise as prestataire_nom,
           (select count(*) from public.signalements s where s.cible_type = 'avis' and s.cible_id = a.id) as nb_signalements
      from public.avis a
      join public.prestataires f on f.id = a.prestataire_id
      left join public.profils c on c.id = a.client_id
     where (motif is null or a.commentaire ilike motif escape '\' or f.nom_entreprise ilike motif escape '\'
            or c.nom_complet ilike motif escape '\')
       and (admin_avis.note is null or a.note = admin_avis.note)
       and (filtre_statut is null or (filtre_statut = 'visible' and a.masque_le is null)
            or (filtre_statut = 'masque' and a.masque_le is not null))
       and (admin_avis.prestataire is null or a.prestataire_id = admin_avis.prestataire)
  ),
  filtres as (select * from base where not coalesce(signales, false) or nb_signalements > 0)
  select jsonb_build_object('total', (select count(*) from filtres), 'page', n, 'taille', t,
    'lignes', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc, x.id)
                          from (select * from filtres order by created_at desc, id limit t offset (n - 1) * t) x), '[]'::jsonb))
  into res;
  return res;
end;
$$;

create or replace function public.admin_moderer_avis(avis uuid, masquer boolean, motif text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  a public.avis;
  raison text := nullif(left(btrim(coalesce(motif, '')), 1000), '');
begin
  perform public.exiger('reviews.manage');
  select * into a from public.avis where id = admin_moderer_avis.avis for update;
  if not found then
    raise exception 'Introuvable' using errcode = 'P0002', hint = 'introuvable';
  end if;
  if raison is null or char_length(raison) < 5 then
    raise exception 'Raison requise' using errcode = 'P0001', hint = 'raison_requise';
  end if;
  if masquer = (a.masque_le is not null) then
    return;
  end if;
  update public.avis
     set masque_le = case when masquer then now() end,
         masque_par = case when masquer then auth.uid() end,
         masque_motif = case when masquer then raison end
   where id = a.id;
  perform public.journaliser(case when masquer then 'avis.masquer' else 'avis.restaurer' end, 'avis', a.id::text,
    jsonb_build_object('visible', a.masque_le is null), jsonb_build_object('visible', not masquer), raison);
  if masquer then
    perform public.pousser(a.client_id, 'Avis masqué',
      'L''équipe Presta Konnect a masqué l''un de vos avis. Écrivez-nous pour en savoir plus.', jsonb_build_object('type', 'avis'));
  end if;
end;
$$;

-- ─── Catalogue ─────────────────────────────────────────────────────────────
create or replace function public.admin_catalogue()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  perform public.exiger('catalog.read');
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', fam.id, 'key', fam.key, 'label', fam.label, 'hint', fam.hint, 'ordre', fam.sort_order, 'actif', fam.actif,
      'metiers', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', m.id, 'key', m.key, 'label', m.label, 'hint', m.hint, 'ordre', m.sort_order, 'actif', m.actif,
          -- Questions posées au client lors d'une demande (modèle du métier).
          'questions', coalesce(jsonb_array_length(case when jsonb_typeof(m.gabarit -> 'champs') = 'array' then m.gabarit -> 'champs' end), 0),
          'forme', m.gabarit ->> 'forme',
          'prestataires', (select count(*) from public.prestataires f where f.category_id = m.id),
          'verifies', (select count(*) from public.prestataires f where f.category_id = m.id and f.verifie),
          'prestations', (select count(*) from public.prestations pr join public.prestataires f on f.id = pr.prestataire_id
                           where f.category_id = m.id and pr.actif),
          'reservations_90j', (select count(*) from public.reservations r join public.prestataires f on f.id = r.prestataire_id
                                where f.category_id = m.id and r.created_at > now() - interval '90 days')
        ) order by m.sort_order, m.label)
        from public.categories m where m.parent_id = fam.id), '[]'::jsonb)
    ) order by fam.sort_order, fam.label)
    from public.categories fam where fam.parent_id is null), '[]'::jsonb);
end;
$$;

create or replace function public.admin_enregistrer_categorie(categorie uuid, parent uuid, label text, hint text default null,
                                                              ordre integer default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  avant public.categories;
  nom text := nullif(left(btrim(coalesce(label, '')), 80), '');
  id_final uuid;
  cle text;
begin
  perform public.exiger('catalog.write');
  if nom is null or char_length(nom) < 2 then
    raise exception 'Libellé requis' using errcode = 'P0001', hint = 'libelle_requis';
  end if;
  if parent is not null and exists (select 1 from public.categories where id = parent and parent_id is not null) then
    raise exception 'Deux niveaux seulement : famille, puis métier' using errcode = 'P0001', hint = 'niveau_invalide';
  end if;

  if categorie is null then
    cle := regexp_replace(public.sans_accent(nom), '[^a-z0-9]+', '_', 'g') || '_' || substr(md5(random()::text), 1, 4);
    insert into public.categories (key, label, hint, sort_order, parent_id)
    values (cle, nom, nullif(btrim(coalesce(hint, '')), ''),
            coalesce(ordre, (select coalesce(max(sort_order), 0) + 10 from public.categories where parent_id is not distinct from parent)),
            parent)
    returning id into id_final;
    perform public.journaliser('catalogue.creer', 'categorie', id_final::text, null,
      jsonb_build_object('label', nom, 'parent', parent));
  else
    select * into avant from public.categories where id = categorie for update;
    if not found then
      raise exception 'Introuvable' using errcode = 'P0002', hint = 'introuvable';
    end if;
    if avant.parent_id is null and parent is not null then
      raise exception 'Une famille ne devient pas un métier' using errcode = 'P0001', hint = 'niveau_invalide';
    end if;
    update public.categories
       set label = nom, hint = nullif(btrim(coalesce(admin_enregistrer_categorie.hint, '')), ''),
           sort_order = coalesce(ordre, sort_order),
           parent_id = case when avant.parent_id is null then null else coalesce(parent, avant.parent_id) end
     where id = categorie;
    id_final := categorie;
    perform public.journaliser('catalogue.modifier', 'categorie', categorie::text,
      jsonb_build_object('label', avant.label, 'hint', avant.hint, 'ordre', avant.sort_order, 'parent', avant.parent_id),
      jsonb_build_object('label', nom, 'hint', admin_enregistrer_categorie.hint, 'ordre', coalesce(ordre, avant.sort_order),
                         'parent', case when avant.parent_id is null then null else coalesce(parent, avant.parent_id) end));
  end if;
  return id_final;
end;
$$;

create or replace function public.admin_activer_categorie(categorie uuid, actif boolean, raison text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  avant boolean;
  motif text := nullif(left(btrim(coalesce(raison, '')), 1000), '');
begin
  perform public.exiger('catalog.write');
  select c.actif into avant from public.categories c where c.id = categorie for update;
  if avant is null then
    raise exception 'Introuvable' using errcode = 'P0002', hint = 'introuvable';
  end if;
  if not admin_activer_categorie.actif and (motif is null or char_length(motif) < 5) then
    raise exception 'Raison requise' using errcode = 'P0001', hint = 'raison_requise';
  end if;
  if avant = admin_activer_categorie.actif then
    return;
  end if;
  update public.categories c set actif = admin_activer_categorie.actif where c.id = categorie;
  perform public.journaliser(case when admin_activer_categorie.actif then 'catalogue.activer' else 'catalogue.desactiver' end,
    'categorie', categorie::text, jsonb_build_object('actif', avant), jsonb_build_object('actif', admin_activer_categorie.actif), motif);
end;
$$;

create or replace function public.admin_prestations(
  recherche text default null, famille uuid default null, filtre_actif boolean default null, mecanique text default null,
  page integer default 1, taille integer default 25
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  t integer := least(greatest(coalesce(taille, 25), 1), 100);
  n integer := greatest(coalesce(page, 1), 1);
  motif text := public.motif_contient(recherche);
  res jsonb;
begin
  perform public.exiger('catalog.read');
  with base as (
    select pr.id, pr.titre, pr.mecanique, pr.forme, pr.regle_prix, pr.prix_fcfa, pr.prix_max_fcfa, pr.unite,
           pr.duree_minutes, pr.actif, pr.accepte_urgence, pr.created_at,
           f.id as prestataire_id, f.nom_entreprise as prestataire_nom, f.verifie, m.label as metier,
           coalesce(fam.label, m.label) as famille,
           (select count(*) from public.reservations r where r.prestation_id = pr.id) as reservations
      from public.prestations pr
      join public.prestataires f on f.id = pr.prestataire_id
      join public.categories m on m.id = f.category_id
      left join public.categories fam on fam.id = m.parent_id
     where (motif is null or pr.titre ilike motif escape '\' or f.nom_entreprise ilike motif escape '\')
       and (famille is null or m.id = famille or m.parent_id = famille)
       and (filtre_actif is null or pr.actif = filtre_actif)
       and (admin_prestations.mecanique is null or pr.mecanique = admin_prestations.mecanique)
  )
  select jsonb_build_object('total', (select count(*) from base), 'page', n, 'taille', t,
    'lignes', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc, x.id)
                          from (select * from base order by created_at desc, id limit t offset (n - 1) * t) x), '[]'::jsonb))
  into res;
  return res;
end;
$$;

create or replace function public.admin_activer_prestation(prestation uuid, actif boolean, raison text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  p public.prestations;
  titulaire uuid;
  motif text := nullif(left(btrim(coalesce(raison, '')), 1000), '');
begin
  perform public.exiger('catalog.write');
  select * into p from public.prestations where id = prestation for update;
  if not found then
    raise exception 'Introuvable' using errcode = 'P0002', hint = 'introuvable';
  end if;
  if motif is null or char_length(motif) < 5 then
    raise exception 'Raison requise' using errcode = 'P0001', hint = 'raison_requise';
  end if;
  if p.actif = admin_activer_prestation.actif then
    return;
  end if;
  update public.prestations set actif = admin_activer_prestation.actif where id = p.id;
  select profil_id into titulaire from public.prestataires where id = p.prestataire_id;
  perform public.journaliser(case when admin_activer_prestation.actif then 'prestation.activer' else 'prestation.desactiver' end,
    'prestataire', p.prestataire_id::text, jsonb_build_object('prestation', p.titre, 'actif', p.actif),
    jsonb_build_object('prestation', p.titre, 'actif', admin_activer_prestation.actif), motif);
  if not admin_activer_prestation.actif then
    perform public.pousser(titulaire, 'Prestation désactivée',
      'L''équipe Presta Konnect a désactivé « ' || p.titre || ' ». Écrivez-nous pour en savoir plus.', jsonb_build_object('type', 'prestation'));
  end if;
end;
$$;

-- ─── Zones ─────────────────────────────────────────────────────────────────
/** Régions (table existante) ; villes et quartiers tels que les fiches les déclarent — rien d'inventé. */
create or replace function public.admin_zones()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not (public.a_la_permission('catalog.read') or public.a_la_permission('zones.write')) then
    raise exception 'Permission refusée : catalog.read' using errcode = '42501', hint = 'permission_refusee';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'code', r.code, 'nom', r.nom, 'ordre', r.sort_order, 'actif', r.actif,
      'prestataires', (select count(*) from public.prestataires f where f.region = r.code),
      'actifs', (select count(*) from public.prestataires f join public.profils p on p.id = f.profil_id
                  where f.region = r.code and f.verifie and p.statut_compte = 'actif'),
      'reservations_90j', (select count(*) from public.reservations x join public.prestataires f on f.id = x.prestataire_id
                            where f.region = r.code and x.created_at > now() - interval '90 days'),
      'localites', coalesce((
        select jsonb_agg(jsonb_build_object('ville', l.ville, 'quartier', l.quartier, 'prestataires', l.nombre)
                         order by l.nombre desc, l.ville)
          from (select coalesce(nullif(btrim(f.ville), ''), '—') as ville, nullif(btrim(f.quartier), '') as quartier, count(*) as nombre
                  from public.prestataires f where f.region = r.code
                 group by 1, 2 order by 3 desc limit 12) l), '[]'::jsonb),
      'zones_intervention', coalesce((
        select jsonb_agg(z.zone order by z.nombre desc, z.zone)
          from (select btrim(zi) as zone, count(*) as nombre
                  from public.prestataires f, unnest(f.zones_intervention) zi
                 where f.region = r.code and btrim(zi) <> ''
                 group by 1 order by 2 desc limit 15) z), '[]'::jsonb)
    ) order by r.sort_order)
    from public.regions r), '[]'::jsonb);
end;
$$;

create or replace function public.admin_activer_region(code text, actif boolean, raison text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  avant boolean;
  motif text := nullif(left(btrim(coalesce(raison, '')), 1000), '');
begin
  perform public.exiger('zones.write');
  select r.actif into avant from public.regions r where r.code = admin_activer_region.code for update;
  if avant is null then
    raise exception 'Introuvable' using errcode = 'P0002', hint = 'introuvable';
  end if;
  if not admin_activer_region.actif and (motif is null or char_length(motif) < 5) then
    raise exception 'Raison requise' using errcode = 'P0001', hint = 'raison_requise';
  end if;
  if avant = admin_activer_region.actif then
    return;
  end if;
  update public.regions r set actif = admin_activer_region.actif where r.code = admin_activer_region.code;
  perform public.journaliser(case when admin_activer_region.actif then 'zone.activer' else 'zone.desactiver' end,
    'region', admin_activer_region.code, jsonb_build_object('actif', avant), jsonb_build_object('actif', admin_activer_region.actif), motif);
end;
$$;

-- ─── Notifications ─────────────────────────────────────────────────────────
create or replace function public.admin_notifications(
  filtre_type text default null, lue text default null, du date default null, au date default null,
  destinataire uuid default null, page integer default 1, taille integer default 25
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  t integer := least(greatest(coalesce(taille, 25), 1), 100);
  n integer := greatest(coalesce(page, 1), 1);
  res jsonb;
begin
  perform public.exiger('notifications.read');
  with base as (
    select no.id, no.type, no.titre, no.corps, no.created_at, no.lue_le, no.reservation_id,
           no.destinataire_id, p.nom_complet as destinataire_nom
      from public.notifications no
      left join public.profils p on p.id = no.destinataire_id
     where (filtre_type is null or no.type = filtre_type)
       and (lue is null or (lue = 'oui' and no.lue_le is not null) or (lue = 'non' and no.lue_le is null))
       and (du is null or no.created_at >= du)
       and (au is null or no.created_at < au + 1)
       and (admin_notifications.destinataire is null or no.destinataire_id = admin_notifications.destinataire)
  )
  select jsonb_build_object('total', (select count(*) from base), 'page', n, 'taille', t,
    'lignes', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc, x.id)
                          from (select * from base order by created_at desc, id limit t offset (n - 1) * t) x), '[]'::jsonb))
  into res;
  return res;
end;
$$;

create or replace function public.admin_envois_push(
  filtre_statut text default null, origine text default null, du date default null, au date default null,
  page integer default 1, taille integer default 25
)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  t integer := least(greatest(coalesce(taille, 25), 1), 100);
  n integer := greatest(coalesce(page, 1), 1);
  res jsonb;
begin
  perform public.exiger('notifications.read');
  with base as (
    select e.id, e.created_at, e.origine, e.titre, e.nb_appareils, e.statut, e.code_http, e.tickets_ok,
           e.tickets_erreur, e.erreur, e.verifie_le, e.destinataire_id, p.nom_complet as destinataire_nom
      from public.envois_push e
      left join public.profils p on p.id = e.destinataire_id
     where (filtre_statut is null or e.statut = filtre_statut)
       and (admin_envois_push.origine is null or e.origine = admin_envois_push.origine)
       and (du is null or e.created_at >= du)
       and (au is null or e.created_at < au + 1)
  )
  select jsonb_build_object('total', (select count(*) from base), 'page', n, 'taille', t,
    'resume', (select jsonb_object_agg(statut, nombre) from (select statut, count(*) as nombre from public.envois_push
                                                                where created_at > now() - interval '7 days' group by 1) s),
    'lignes', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc, x.id desc)
                          from (select * from base order by created_at desc, id desc limit t offset (n - 1) * t) x), '[]'::jsonb))
  into res;
  return res;
end;
$$;

-- ─── Recherche globale : les signalements aussi ────────────────────────────
-- (inchangée : un signalement se retrouve depuis la file de modération.)

-- ─── Droits d'exécution ────────────────────────────────────────────────────
do $$
declare
  f text;
begin
  foreach f in array array[
    'admin_actions_requises()', 'admin_indicateurs_contenu(date, date)',
    'admin_signalements(text, text, text, integer, integer)', 'admin_signalement(uuid)',
    'admin_traiter_signalement(uuid, text, text, text, boolean)',
    'admin_avis(text, integer, text, uuid, boolean, integer, integer)', 'admin_moderer_avis(uuid, boolean, text)',
    'admin_catalogue()', 'admin_enregistrer_categorie(uuid, uuid, text, text, integer)',
    'admin_activer_categorie(uuid, boolean, text)',
    'admin_prestations(text, uuid, boolean, text, integer, integer)', 'admin_activer_prestation(uuid, boolean, text)',
    'admin_zones()', 'admin_activer_region(text, boolean, text)',
    'admin_notifications(text, text, date, date, uuid, integer, integer)',
    'admin_envois_push(text, text, date, date, integer, integer)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;
