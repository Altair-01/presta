-- Réservation à capacité, séries et urgence dans la recherche.
--
-- Capacité : un salon à trois fauteuils prend trois clientes à 10 h. Un
-- créneau n'est plus « pris » dès la première réservation, mais quand la
-- capacité du prestataire est atteinte. Le serveur ne publie plus que les
-- plages saturées : les versions installées, qui calculent les heures libres
-- à partir de cette liste, en profitent sans mise à jour.
--
-- Séries : ménage chaque mardi, cours toutes les deux semaines. Le client
-- réserve une première date et le nombre de répétitions ; toutes les dates
-- sont vérifiées et créées d'un coup, et la série se confirme, se refuse ou
-- s'annule d'un bloc.
--
-- Urgence : la recherche peut ne montrer que les prestataires qui
-- interviennent en urgence.

-- ---------------------------------------------------------------------------
-- Capacité.
-- ---------------------------------------------------------------------------
alter table public.prestataires
  add column if not exists capacite smallint not null default 1 check (capacite between 1 and 20);

comment on column public.prestataires.capacite is
  'Clients servis en même temps (fauteuils, équipes). 1 par défaut.';

-- Plages où le prestataire est complet : là où les réservations confirmées
-- qui se chevauchent atteignent sa capacité. Plages contiguës fusionnées.
create or replace function public.saturations_du_jour(presta uuid, jour date, sauf uuid default null)
returns table (debut integer, fin integer)
language sql
stable
security definer
set search_path = public
as $$
  with occ as (
    select o.debut, o.fin from public.occupations_du_jour(presta, jour, sauf) o
  ),
  cap as (
    select coalesce((select capacite from public.prestataires where id = presta), 1) as c
  ),
  bornes as (
    select distinct x from (select debut as x from occ union select fin from occ) b
  ),
  segments as (
    select x as a, lead(x) over (order by x) as b from bornes
  ),
  pleins as (
    select s.a, s.b
      from segments s, cap
     where s.b is not null
       and (select count(*) from occ where occ.debut < s.b and occ.fin > s.a) >= cap.c
  ),
  ilots as (
    select a, b, sum(case when a = precedent then 0 else 1 end) over (order by a) as groupe
      from (select a, b, lag(b) over (order by a) as precedent from pleins) t
  )
  select min(a), max(b) from ilots group by groupe order by 1;
$$;

revoke all on function public.saturations_du_jour(uuid, date, uuid) from public, anon;
grant execute on function public.saturations_du_jour(uuid, date, uuid) to authenticated;

create or replace function public.creneau_disponible(
  presta uuid, type_creneau text, date_debut date, heure_debut time without time zone,
  duree_heures numeric, date_fin date, sauf uuid default null
)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  jour date;
  v_debut int;
  v_fin int;
begin
  if date_debut < current_date then
    return false;
  end if;

  for jour in
    select generate_series(date_debut, coalesce(date_fin, date_debut), interval '1 day')::date
  loop
    if type_creneau = 'horaire' then
      v_debut := (extract(epoch from heure_debut) / 60)::int;
      v_fin := v_debut + (duree_heures * 60)::int;
      -- Une plage d'ouverture doit couvrir tout le créneau.
      if not exists (select 1 from public.ouvertures_du_jour(presta, jour) o
                     where o.debut <= v_debut and o.fin >= v_fin) then
        return false;
      end if;
    else
      -- Journée ou période : chaque jour doit être ouvert.
      if not exists (select 1 from public.ouvertures_du_jour(presta, jour)) then
        return false;
      end if;
      v_debut := 0;
      v_fin := 1440;
    end if;

    -- Complet sur une partie du créneau : il n'y a plus de place.
    if exists (select 1 from public.saturations_du_jour(presta, jour, sauf) s
               where s.debut < v_fin and s.fin > v_debut) then
      return false;
    end if;
  end loop;

  return true;
end;
$$;

-- Le calendrier publie les plages complètes, pas chaque réservation.
create or replace function public.calendrier_prestataire(presta uuid, du date, au date)
returns table (jour date, etat text, ouvertures jsonb, occupations jsonb)
language sql
stable
security definer
set search_path = public
as $$
  select
    j::date,
    case
      when j::date < current_date then 'passe'
      when not exists (select 1 from public.ouvertures_du_jour(presta, j::date)) then 'ferme'
      when exists (select 1 from public.saturations_du_jour(presta, j::date) s
                   where s.debut = 0 and s.fin = 1440) then 'pris'
      else 'libre'
    end,
    coalesce((select jsonb_agg(jsonb_build_array(o.debut, o.fin) order by o.debut)
              from public.ouvertures_du_jour(presta, j::date) o), '[]'::jsonb),
    coalesce((select jsonb_agg(jsonb_build_array(s.debut, s.fin) order by s.debut)
              from public.saturations_du_jour(presta, j::date) s), '[]'::jsonb)
  from generate_series(du, least(au, du + 92), interval '1 day') as j
  -- Seuls les prestataires publiés (ou soi-même) exposent leur calendrier.
  where exists (select 1 from public.prestataires p
                where p.id = presta and (p.verifie or p.profil_id = auth.uid()));
$$;

-- ---------------------------------------------------------------------------
-- Séries.
-- ---------------------------------------------------------------------------
alter table public.prestations
  add column if not exists accepte_recurrence boolean not null default false;

comment on column public.prestations.accepte_recurrence is
  'Le client peut réserver la même prestation à intervalle régulier.';

alter table public.reservations
  add column if not exists serie_id uuid,
  add column if not exists serie_rang smallint,
  add column if not exists serie_frequence text check (serie_frequence in ('hebdo', 'bimensuel', 'mensuel')),
  add column if not exists serie_occurrences smallint check (serie_occurrences between 2 and 12);

alter table public.reservations drop constraint if exists reservations_serie_coherente;
alter table public.reservations add constraint reservations_serie_coherente check (
  (serie_id is null and serie_rang is null and serie_frequence is null and serie_occurrences is null)
  or (serie_id is not null and serie_rang between 1 and serie_occurrences
      and serie_frequence is not null and serie_occurrences is not null)
);

create index if not exists reservations_serie_idx on public.reservations (serie_id, serie_rang);

create or replace function public.libelle_serie(frequence text, occurrences smallint)
returns text
language sql
immutable
set search_path = public
as $$
  select case frequence
           when 'hebdo' then 'chaque semaine'
           when 'bimensuel' then 'toutes les deux semaines'
           when 'mensuel' then 'chaque mois'
         end || ', ' || occurrences || ' fois';
$$;

create or replace function public.decaler_serie(jour date, frequence text, rang integer)
returns date
language sql
immutable
set search_path = public
as $$
  select (jour + case frequence
                   when 'hebdo' then make_interval(days => 7 * (rang - 1))
                   when 'bimensuel' then make_interval(days => 14 * (rang - 1))
                   else make_interval(months => rang - 1)
                 end)::date;
$$;

-- À l'envoi par le client : la série est vérifiée, et seule la première date
-- se présente comme telle. Security invoker : current_user y dit si c'est le
-- client qui écrit, ou le serveur qui crée les dates suivantes.
create or replace function public.reservations_preparer_serie()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  permise boolean;
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  if new.serie_frequence is null then
    new.serie_id := null;
    new.serie_rang := null;
    new.serie_occurrences := null;
    return new;
  end if;

  select accepte_recurrence into permise from public.prestations where id = new.prestation_id;
  if not coalesce(permise, false) or new.urgence or new.hors_calendrier then
    raise exception 'Cette prestation ne se réserve pas en série'
      using errcode = 'P0001', hint = 'serie_non_proposee';
  end if;
  if new.serie_occurrences is null then
    raise exception 'Indiquez le nombre de répétitions' using errcode = 'P0001', hint = 'serie_invalide';
  end if;
  new.serie_id := new.id;
  new.serie_rang := 1;
  return new;
end;
$$;

drop trigger if exists reservations_b_serie on public.reservations;
create trigger reservations_b_serie
  before insert on public.reservations
  for each row execute function public.reservations_preparer_serie();

-- Après la première date, les suivantes. Si l'une n'est pas libre, rien
-- n'est créé et le client sait laquelle.
create or replace function public.reservations_creer_serie()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  rang integer;
  jour date;
  fin date;
begin
  for rang in 2 .. new.serie_occurrences loop
    jour := public.decaler_serie(new.date_evenement, new.serie_frequence, rang);
    fin := case when new.date_fin is null then null
                else jour + (new.date_fin - new.date_evenement) end;
    if not public.creneau_disponible(new.prestataire_id, new.type_creneau, jour,
                                     new.heure_debut, new.duree_heures, fin) then
      raise exception 'Le prestataire n''est pas libre le %', to_char(jour, 'DD/MM/YYYY')
        using errcode = 'P0001', hint = 'serie_indisponible';
    end if;

    insert into public.reservations (
      prestataire_id, client_id, date_evenement, type_creneau, heure_debut, duree_heures, date_fin,
      lieu, nb_personnes, message, prestation_id, reponses, options_choisies, quantite,
      reponse_attendue_avant, serie_id, serie_rang, serie_frequence, serie_occurrences
    ) values (
      new.prestataire_id, new.client_id, jour, new.type_creneau, new.heure_debut, new.duree_heures, fin,
      new.lieu, new.nb_personnes, new.message, new.prestation_id, new.reponses,
      (select coalesce(jsonb_agg(jsonb_build_object('id', o ->> 'id', 'quantite', o -> 'quantite')), '[]'::jsonb)
         from jsonb_array_elements(new.options_choisies) o),
      new.quantite, new.reponse_attendue_avant, new.serie_id, rang, new.serie_frequence, new.serie_occurrences
    );
  end loop;
  return new;
end;
$$;

revoke all on function public.reservations_creer_serie() from public, anon, authenticated;

drop trigger if exists reservations_z_serie on public.reservations;
create trigger reservations_z_serie
  after insert on public.reservations
  for each row
  when (new.serie_rang = 1)
  execute function public.reservations_creer_serie();

-- Confirmer, refuser ou annuler la première date vaut pour toute la série
-- encore en attente.
create or replace function public.reservations_propager_serie()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.reservations
     set statut = new.statut
   where serie_id = new.serie_id
     and serie_rang > 1
     and statut = 'en_attente';
  return new;
end;
$$;

revoke all on function public.reservations_propager_serie() from public, anon, authenticated;

drop trigger if exists reservations_serie_propager on public.reservations;
create trigger reservations_serie_propager
  after update of statut on public.reservations
  for each row
  when (new.serie_rang = 1 and old.statut = 'en_attente'
        and new.statut in ('confirmee', 'refusee', 'annulee'))
  execute function public.reservations_propager_serie();

-- La série, comme le reste de la demande, ne se réécrit pas après l'envoi.
create or replace function public.reservations_champs_serveur()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if current_user in ('authenticated', 'anon') then
    new.vue_le := old.vue_le;
    new.prix_convenu_fcfa := old.prix_convenu_fcfa;
    new.terminee_le := old.terminee_le;
    new.serie_id := old.serie_id;
    new.serie_rang := old.serie_rang;
    new.serie_frequence := old.serie_frequence;
    new.serie_occurrences := old.serie_occurrences;
  end if;
  if new.statut = 'terminee' and old.statut is distinct from 'terminee' then
    new.terminee_le := coalesce(new.terminee_le, now());
  end if;
  return new;
end;
$$;

-- Une série ne demande l'avis du client qu'à sa dernière date.
create or replace function public.notifier_cloture()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  entreprise text;
begin
  if new.serie_rang is not null and new.serie_rang < new.serie_occurrences then
    return new;
  end if;
  select nom_entreprise into entreprise from public.prestataires where id = new.prestataire_id;
  insert into public.notifications (destinataire_id, type, titre, corps, reservation_id)
  values (new.client_id, 'prestation_terminee', 'Comment s''est passée la prestation ?',
          'Votre avis sur ' || entreprise || ' aide les prochains clients à choisir.', new.id);
  return new;
end;
$$;

create or replace function public.reservations_limiter_demandes()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'public'
AS $function$
declare
  en_cours int;
begin
  -- Pas d'utilisateur d'API (tâche planifiée, webhook) : aucune limite.
  if auth.uid() is null or auth.role() = 'service_role' then
    return new;
  end if;
  -- Une série compte pour une seule demande.
  if coalesce(new.serie_rang, 1) > 1 then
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
$function$;

create or replace function public.notifier_reservation()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  presta record;
  p public.prestations;
  creneau text;
  details text;
  champ jsonb;
  valeur text;
  opt jsonb;
  directe boolean := false;
begin
  -- Les occurrences suivantes d'une série suivent la première : elle seule
  -- a sa carte dans le fil et ses notifications.
  if coalesce(new.serie_rang, 1) > 1 then
    return new;
  end if;

  select pr.profil_id, pr.nom_entreprise into presta
  from public.prestataires pr where pr.id = new.prestataire_id;

  if new.prestation_id is not null then
    select * into p from public.prestations where id = new.prestation_id;
  end if;

  creneau := case
    when new.urgence then 'Urgence · dès que possible'
    when new.hors_calendrier then 'À livrer pour le ' || to_char(new.date_evenement, 'DD/MM/YYYY')
    else public.resume_creneau(new)
  end;

  if tg_op = 'INSERT' then
    directe := p.mecanique = 'instantanee' and not new.urgence;
    details := case when directe then 'Réservation · ' else 'Demande de réservation · ' end || creneau
      || coalesce(E'\nPrestation : ' || p.titre, '')
      || coalesce(E'\nRépétition : ' || public.libelle_serie(new.serie_frequence, new.serie_occurrences), '');

    -- Les réponses, dans l'ordre des questions.
    if p.id is not null then
      for champ in select * from jsonb_array_elements(p.champs) loop
        valeur := new.reponses ->> (champ ->> 'cle');
        if valeur is not null then
          details := details || E'\n' || (champ ->> 'libelle') || ' : '
            || case champ ->> 'type'
                 when 'oui_non' then case when valeur in ('true', 'oui') then 'oui' else 'non' end
                 else valeur
               end;
        end if;
      end loop;
    else
      details := details
        || coalesce(E'\nLieu : ' || nullif(btrim(new.lieu), ''), '')
        || coalesce(E'\nPersonnes : ' || new.nb_personnes, '');
    end if;

    if new.quantite is not null then
      details := details || E'\nQuantité : ' || new.quantite || coalesce(' ' || p.unite, '');
    end if;

    for opt in select * from jsonb_array_elements(new.options_choisies) loop
      details := details || E'\nOption : ' || (opt ->> 'libelle')
        || case when (opt ->> 'quantite')::integer > 1 then ' × ' || (opt ->> 'quantite') else '' end;
    end loop;

    if new.estimation_fcfa is not null then
      details := details || E'\nEstimation : '
        || to_char(new.estimation_fcfa, 'FM999G999G999') || ' FCFA'
        || coalesce(' à ' || to_char(new.estimation_max_fcfa, 'FM999G999G999') || ' FCFA', '');
    end if;

    details := details || coalesce(E'\n\n' || nullif(btrim(new.message), ''), '');

    insert into public.messages (reservation_id, auteur_id, contenu, type)
    values (new.id, new.client_id, left(details, 2000), 'demande');

    insert into public.notifications (destinataire_id, type, titre, corps, reservation_id)
    values (presta.profil_id, 'nouvelle_demande',
            case when new.urgence then 'Demande urgente'
                 when directe then 'Nouvelle réservation'
                 else 'Nouvelle demande' end,
            coalesce(p.titre || ' · ', '') || creneau
              || case when directe then '.' else '. Vous avez 48 h pour répondre.' end, new.id);
  elsif new.statut is distinct from old.statut then
    if new.statut = 'confirmee' then
      insert into public.notifications (destinataire_id, type, titre, corps, reservation_id)
      values (new.client_id, 'reservation_confirmee', 'Réservation confirmée',
              presta.nom_entreprise || ' a confirmé : ' || creneau || '.', new.id);
    elsif new.statut = 'refusee' then
      insert into public.notifications (destinataire_id, type, titre, corps, reservation_id)
      values (new.client_id, 'reservation_refusee', 'Demande refusée',
              presta.nom_entreprise || ' n''est pas disponible : ' || creneau || '.', new.id);
    end if;
  end if;
  return new;
end;
$function$;

-- ---------------------------------------------------------------------------
-- Recherche : capacité et urgence.
-- ---------------------------------------------------------------------------
drop function if exists public.rechercher_prestataires(text, text, text, date, integer, numeric, boolean, integer);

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
    select nullif(replace(replace(replace(public.sans_accent(trim(terme)), '', '\'), '%', '\%'), '_', '\_'), '') as t,
           nullif(replace(replace(replace(public.sans_accent(trim(zone)),  '', '\'), '%', '\%'), '_', '\_'), '') as z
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
           or public.sans_accent(m.label) like '%' || c.t || '%' escape ''
           or public.sans_accent(f.label) like '%' || c.t || '%' escape ''
           or public.sans_accent(p.nom_entreprise) like '%' || c.t || '%' escape '')
      and (c.z is null
           or public.sans_accent(p.quartier) like '%' || c.z || '%' escape ''
           or public.sans_accent(p.ville) like '%' || c.z || '%' escape ''
           or exists (select 1 from unnest(p.zones_intervention) zi
                      where public.sans_accent(zi) like '%' || c.z || '%' escape ''))
      -- « C'est urgent » : seuls ceux qui interviennent en urgence.
      and (not coalesce(rechercher_prestataires.urgence, false)
           or exists (select 1 from public.prestations pr
                      where pr.prestataire_id = p.id and pr.actif and pr.accepte_urgence))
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
        when exists (select 1 from public.saturations_du_jour(k.id, jour) s
                     where s.debut = 0 and s.fin = 1440) then 'pris'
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

grant execute on function public.rechercher_prestataires(text, text, text, date, integer, numeric, boolean, integer, boolean)
  to anon, authenticated;
