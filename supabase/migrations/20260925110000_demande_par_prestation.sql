-- La demande suit la prestation.
--
-- Jusqu'ici la demande posait les mêmes questions à tout le monde : un
-- plombier se voyait demander un nombre de personnes, une coiffeuse le nom de
-- la salle. Désormais une demande peut viser une prestation, et elle en
-- reprend les questions, les options et la règle de prix.
--
-- Additive : sans `prestation_id`, une demande se comporte exactement comme
-- avant. Les builds déjà installées continuent de fonctionner.
--
-- Trois garde-fous, parce que tout ce qui vient du téléphone peut être forgé :
--  - le prix des options est relu en base, jamais pris sur parole ;
--  - l'estimation est calculée par le serveur ;
--  - une demande « hors calendrier » (livraison, urgence) ne peut pas être
--    déclarée par le client pour contourner le contrôle de disponibilité.

alter table public.reservations
  add column if not exists prestation_id uuid references public.prestations (id) on delete set null,
  add column if not exists reponses jsonb not null default '{}'::jsonb,
  add column if not exists options_choisies jsonb not null default '[]'::jsonb,
  add column if not exists quantite integer,
  add column if not exists urgence boolean not null default false,
  add column if not exists hors_calendrier boolean not null default false,
  add column if not exists estimation_fcfa integer,
  add column if not exists estimation_max_fcfa integer;

alter table public.reservations
  drop constraint if exists reservations_reponses_forme,
  add constraint reservations_reponses_forme check (
    jsonb_typeof(reponses) = 'object' and pg_column_size(reponses) <= 16384
  ),
  drop constraint if exists reservations_options_forme,
  add constraint reservations_options_forme check (
    jsonb_typeof(options_choisies) = 'array' and jsonb_array_length(options_choisies) <= 15
  ),
  drop constraint if exists reservations_quantite,
  add constraint reservations_quantite check (quantite is null or quantite between 1 and 10000);

create index if not exists reservations_prestation_idx on public.reservations (prestation_id);

comment on column public.reservations.hors_calendrier is
  'Livraison à une date ou urgence : ni le contrôle de créneau ni le calendrier du prestataire ne s''appliquent. Posé par le serveur, jamais par le client.';

-- ---------------------------------------------------------------------------
-- Ce qui dépend de la prestation, calculé au moment de la demande.
-- Nommé pour passer avant `reservations_creneau` : les déclencheurs BEFORE
-- s'exécutent par ordre alphabétique, et le contrôle de créneau a besoin de
-- savoir si la demande est hors calendrier.
-- ---------------------------------------------------------------------------
create or replace function public.reservations_depuis_prestation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  p public.prestations;
  champ jsonb;
  valeur text;
  propres jsonb := '{}'::jsonb;
  choix jsonb;
  opt public.prestation_options;
  qte integer;
  options_resolues jsonb := '[]'::jsonb;
  total_options integer := 0;
  base integer;
begin
  -- En modification, rien de tout cela ne bouge : c'est ce qui a été demandé.
  if tg_op = 'UPDATE' then
    new.prestation_id := old.prestation_id;
    new.reponses := old.reponses;
    new.options_choisies := old.options_choisies;
    new.quantite := old.quantite;
    new.urgence := old.urgence;
    new.hors_calendrier := old.hors_calendrier;
    new.estimation_fcfa := old.estimation_fcfa;
    new.estimation_max_fcfa := old.estimation_max_fcfa;
    return new;
  end if;

  -- Demande à l'ancienne : on neutralise tout ce qui pourrait avoir été glissé.
  if new.prestation_id is null then
    new.reponses := '{}'::jsonb;
    new.options_choisies := '[]'::jsonb;
    new.quantite := null;
    new.urgence := false;
    new.hors_calendrier := false;
    new.estimation_fcfa := null;
    new.estimation_max_fcfa := null;
    return new;
  end if;

  select * into p from public.prestations
   where id = new.prestation_id and prestataire_id = new.prestataire_id and actif;
  if not found then
    raise exception 'Cette prestation n''est plus proposée'
      using errcode = 'P0001', hint = 'prestation_invalide';
  end if;

  -- Réponses : on ne garde que les questions de la prestation, et on exige
  -- celles qui sont obligatoires. Les photos arrivent ensuite dans le fil.
  for champ in select * from jsonb_array_elements(p.champs) loop
    valeur := nullif(btrim(new.reponses ->> (champ ->> 'cle')), '');
    if valeur is not null then
      if char_length(valeur) > 1000 then
        raise exception 'Réponse trop longue : %', champ ->> 'libelle'
          using errcode = 'P0001', hint = 'reponse_trop_longue';
      end if;
      propres := propres || jsonb_build_object(champ ->> 'cle', valeur);
    elsif coalesce((champ ->> 'requis')::boolean, false) and champ ->> 'type' <> 'photos' then
      raise exception 'Réponse manquante : %', champ ->> 'libelle'
        using errcode = 'P0001', hint = 'reponse_manquante';
    end if;
  end loop;
  new.reponses := propres;

  -- Options : le client n'envoie que l'identifiant et la quantité ; le libellé
  -- et le prix sont relus ici.
  for choix in select * from jsonb_array_elements(new.options_choisies) loop
    select * into opt from public.prestation_options
     where id = (choix ->> 'id')::uuid and prestation_id = p.id and actif;
    if not found then
      raise exception 'Une option choisie n''est plus proposée'
        using errcode = 'P0001', hint = 'option_invalide';
    end if;
    qte := least(greatest(coalesce((choix ->> 'quantite')::integer, 1), 1), opt.quantite_max);
    options_resolues := options_resolues || jsonb_build_array(jsonb_build_object(
      'id', opt.id, 'libelle', opt.libelle, 'prix_fcfa', opt.prix_fcfa, 'quantite', qte));
    total_options := total_options + opt.prix_fcfa * qte;
  end loop;
  new.options_choisies := options_resolues;

  if new.urgence and not p.accepte_urgence then
    raise exception 'Ce prestataire n''intervient pas en urgence pour cette prestation'
      using errcode = 'P0001', hint = 'urgence_non_proposee';
  end if;

  -- Un rendez-vous dure ce que dure la prestation, pas ce que le client écrit.
  if p.forme = 'creneau' and not new.urgence then
    if new.type_creneau <> 'horaire' then
      raise exception 'Cette prestation se réserve sur un créneau horaire'
        using errcode = 'P0001', hint = 'creneau_attendu';
    end if;
    new.duree_heures := round(p.duree_minutes / 60.0, 2);
  end if;

  new.hors_calendrier := p.forme = 'delai' or new.urgence;

  -- Estimation, à titre indicatif : le prix se confirme avec le prestataire.
  base := case p.regle_prix
    when 'fixe' then p.prix_fcfa
    when 'fourchette' then p.prix_fcfa
    when 'unite' then p.prix_fcfa * coalesce(new.quantite, 1)
    when 'heure' then round(p.prix_fcfa * case
                        when new.type_creneau = 'horaire' then new.duree_heures
                        else coalesce(new.quantite, 1) end)::integer
    else null
  end;
  new.estimation_fcfa := case when base is not null then base + total_options end;
  new.estimation_max_fcfa := case when p.regle_prix = 'fourchette' then p.prix_max_fcfa + total_options end;

  return new;
end;
$$;

revoke all on function public.reservations_depuis_prestation() from public, anon, authenticated;

drop trigger if exists reservations_a_prestation on public.reservations;
create trigger reservations_a_prestation
  before insert or update on public.reservations
  for each row execute function public.reservations_depuis_prestation();

-- ---------------------------------------------------------------------------
-- Contrôle de créneau : une demande hors calendrier ne vérifie que la date.
-- ---------------------------------------------------------------------------
create or replace function public.reservations_verifier_creneau()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.hors_calendrier then
    if tg_op = 'INSERT' and new.date_evenement < current_date then
      raise exception 'Cette date est passée'
        using errcode = 'P0001', hint = 'creneau_indisponible';
    end if;
    return new;
  end if;

  if tg_op = 'INSERT' then
    if not public.creneau_disponible(new.prestataire_id, new.type_creneau, new.date_evenement,
                                     new.heure_debut, new.duree_heures, new.date_fin) then
      raise exception 'Ce créneau n''est pas disponible chez ce prestataire'
        using errcode = 'P0001', hint = 'creneau_indisponible';
    end if;
  elsif new.statut = 'confirmee' and old.statut is distinct from 'confirmee' then
    if not public.creneau_disponible(new.prestataire_id, new.type_creneau, new.date_evenement,
                                     new.heure_debut, new.duree_heures, new.date_fin, new.id) then
      raise exception 'Ce créneau est déjà confirmé pour une autre réservation'
        using errcode = 'P0001', hint = 'creneau_indisponible';
    end if;
  end if;
  return new;
end;
$$;

-- Une commande à livrer ou une urgence n'occupent pas la journée du prestataire.
create or replace function public.occupations_du_jour(presta uuid, jour date, sauf uuid default null)
returns table (debut integer, fin integer)
language sql
stable
security definer
set search_path = public
as $$
  select
    case when r.type_creneau = 'horaire'
      then (extract(epoch from r.heure_debut) / 60)::int else 0 end,
    case when r.type_creneau = 'horaire'
      then (extract(epoch from r.heure_debut) / 60 + r.duree_heures * 60)::int else 1440 end
  from public.reservations r
  where r.prestataire_id = presta
    and r.statut = 'confirmee'
    and not r.hors_calendrier
    and (sauf is null or r.id <> sauf)
    and jour between r.date_evenement and coalesce(r.date_fin, r.date_evenement);
$$;

revoke all on function public.occupations_du_jour(uuid, date, uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Premier message du fil : il porte désormais la prestation, les réponses, les
-- options et l'estimation. Il est écrit en texte par le serveur — les builds
-- déjà installées l'affichent donc sans mise à jour.
-- ---------------------------------------------------------------------------
create or replace function public.notifier_reservation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  presta record;
  p public.prestations;
  creneau text;
  details text;
  champ jsonb;
  valeur text;
  opt jsonb;
begin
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
    details := 'Demande de réservation · ' || creneau
      || coalesce(E'\nPrestation : ' || p.titre, '');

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
            case when new.urgence then 'Demande urgente' else 'Nouvelle demande' end,
            coalesce(p.titre || ' · ', '') || creneau || '. Vous avez 48 h pour répondre.', new.id);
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
$$;

revoke all on function public.notifier_reservation() from public, anon, authenticated;
