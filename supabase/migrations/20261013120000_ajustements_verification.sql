-- Ajustements de la vérification et de l'inscription (13/10/2026, retours de test).
--
-- 1. Le selfie redevient obligatoire (photo de la personne tenant sa pièce) ; il est effacé
--    avec le reste.
-- 2. Les pièces ne sont plus effacées quand l'équipe demande une correction : le prestataire
--    ne corrige que ce qui manque. Effacement à la validation, ou 30 jours après le dépôt.
-- 3. Le prestataire indique la nature de sa pièce (CNI, passeport, carte CEDEAO, permis) à
--    l'envoi du dossier ; l'équipe la confirme ou la corrige en validant.
-- 4. Métier libre : un métier absent du catalogue (« designeur de chaussures ») se déclare en
--    choisissant « Autre métier » dans une famille et en le nommant (`metier_libre`). Il est
--    cherchable, affiché partout à la place du libellé, et le changer retire le badge.
-- 5. Le numéro de portable donné à l'inscription est gardé dans les coordonnées privées.

-- ─── 1 à 3. Vérification ────────────────────────────────────────────────────
drop trigger if exists verifications_effacer_pieces on public.verifications;
create trigger verifications_effacer_pieces
  after update of statut on public.verifications
  for each row
  when (old.statut = 'soumise' and new.statut = 'validee')
  execute function public.verification_effacer_a_la_decision();

drop function if exists public.soumettre_verification();
create or replace function public.soumettre_verification(piece text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  fiche uuid := public.ma_fiche();
  manquantes text[];
begin
  if fiche is null then
    raise exception 'Créez d''abord votre fiche' using errcode = 'P0001', hint = 'sans_fiche';
  end if;
  if not public.dossier_modifiable(fiche) then
    raise exception 'Ce dossier est déjà soumis' using errcode = 'P0001', hint = 'deja_soumis';
  end if;
  -- Les versions installées n'envoient pas encore la nature de la pièce : l'équipe la saisira.
  if piece is not null and piece not in ('cni', 'passeport', 'carte_cedeao', 'permis', 'autre') then
    raise exception 'Type de pièce inconnu' using errcode = 'P0001', hint = 'piece_inconnue';
  end if;

  select array_agg(t) into manquantes
    from unnest(array['identite_recto', 'identite_verso', 'selfie']) t
   where not exists (select 1 from public.pieces_verification where prestataire_id = fiche and type = t);
  if manquantes is not null then
    raise exception 'Pièces manquantes : %', array_to_string(manquantes, ', ')
      using errcode = 'P0001', hint = 'pieces_manquantes';
  end if;

  insert into public.verifications (prestataire_id, statut, soumise_le, identite_piece)
  values (fiche, 'soumise', now(), piece)
  on conflict (prestataire_id) do update
    set statut = 'soumise', soumise_le = now(), motif_refus = null, examinee_le = null, examinee_par = null,
        identite_mode = null, identite_piece = excluded.identite_piece, pieces_effacees_le = null;
end;
$$;
revoke all on function public.soumettre_verification(text) from public, anon;
grant execute on function public.soumettre_verification(text) to authenticated;

-- En validant, l'équipe confirme la nature déclarée (ou la corrige).
create or replace function public.examiner_verification(
  prestataire uuid,
  valider boolean,
  motif text default null,
  mode text default 'document',
  piece text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  fiche public.prestataires;
  langue text;
  declaree text;
begin
  if not public.a_la_permission('providers.validate') then
    raise exception 'Non autorisé' using errcode = 'P0001', hint = 'non_autorise';
  end if;
  select * into fiche from public.prestataires where id = prestataire;
  select identite_piece into declaree from public.verifications where prestataire_id = prestataire and statut = 'soumise';
  if not found then
    raise exception 'Aucun dossier en attente d''examen' using errcode = 'P0001', hint = 'rien_a_examiner';
  end if;
  langue := public.langue_de(fiche.profil_id);

  if valider then
    mode := coalesce(nullif(mode, ''), 'document');
    piece := coalesce(nullif(piece, ''), declaree);
    if mode not in ('document', 'telephone', 'visio') then
      raise exception 'Mode de contrôle inconnu' using errcode = 'P0001', hint = 'mode_inconnu';
    end if;
    if piece is not null and piece not in ('cni', 'passeport', 'carte_cedeao', 'permis', 'autre') then
      raise exception 'Type de pièce inconnu' using errcode = 'P0001', hint = 'piece_inconnue';
    end if;
    update public.verifications
       set statut = 'validee', examinee_le = now(), examinee_par = auth.uid(), motif_refus = null,
           identite_mode = mode, identite_piece = piece
     where prestataire_id = prestataire;
    update public.prestataires set verifie = true, verifie_at = now() where id = prestataire;
    perform public.pousser(fiche.profil_id,
      public.selon_langue(langue, 'Votre fiche est vérifiée', 'Your profile is verified'),
      public.selon_langue(langue, fiche.nom_entreprise || ' est désormais visible des clients.',
                                  fiche.nom_entreprise || ' is now visible to clients.'),
      jsonb_build_object('type', 'verification'));
    perform public.journaliser('prestataire.valider', 'prestataire', prestataire::text,
      jsonb_build_object('verifie', fiche.verifie),
      jsonb_build_object('verifie', true, 'identite_mode', mode, 'identite_piece', piece));
  else
    motif := nullif(left(btrim(coalesce(motif, '')), 500), '');
    if motif is null then
      raise exception 'Indiquez au prestataire ce qu''il doit corriger' using errcode = 'P0001', hint = 'motif_requis';
    end if;
    update public.verifications
       set statut = 'refusee', examinee_le = now(), examinee_par = auth.uid(), motif_refus = motif
     where prestataire_id = prestataire;
    perform public.pousser(fiche.profil_id,
      public.selon_langue(langue, 'Dossier à compléter', 'Your application needs changes'), motif,
      jsonb_build_object('type', 'verification'));
    perform public.journaliser('prestataire.demander_correction', 'prestataire', prestataire::text,
      jsonb_build_object('verification', 'soumise'), jsonb_build_object('verification', 'refusee'), motif);
  end if;
end;
$$;
revoke all on function public.examiner_verification(uuid, boolean, text, text, text) from public, anon;
grant execute on function public.examiner_verification(uuid, boolean, text, text, text) to authenticated;

-- ─── 4. Métier libre ─────────────────────────────────────────────────────────
alter table public.prestataires
  add column if not exists metier_libre text
    check (metier_libre is null or char_length(btrim(metier_libre)) between 2 and 60);

comment on column public.prestataires.metier_libre is
  'Métier absent du catalogue, nommé par le prestataire ; requis avec un métier « Autre métier » (slug autre-…).';

-- Un « Autre métier » par famille.
insert into public.categories (key, label, slug, parent_id, sort_order)
select 'autre_' || f.key, 'Autre métier', 'autre-' || f.slug, f.id, 999
  from public.categories f
 where f.parent_id is null
on conflict do nothing;

-- Avec « Autre métier », le nom est requis ; avec un métier du catalogue, il est retiré.
create or replace function public.prestataires_metier_libre()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  libre boolean;
begin
  select c.slug like 'autre-%' into libre from public.categories c where c.id = new.category_id;
  new.metier_libre := nullif(left(btrim(coalesce(new.metier_libre, '')), 60), '');
  if coalesce(libre, false) then
    if new.metier_libre is null or char_length(new.metier_libre) < 2 then
      raise exception 'Nommez votre métier' using errcode = 'P0001', hint = 'metier_libre_requis';
    end if;
  else
    new.metier_libre := null;
  end if;
  return new;
end;
$$;
revoke all on function public.prestataires_metier_libre() from public, anon, authenticated;

-- « a » : passe avant l'indexation de la recherche (ordre alphabétique des déclencheurs).
drop trigger if exists prestataires_a_metier_libre on public.prestataires;
create trigger prestataires_a_metier_libre
  before insert or update on public.prestataires
  for each row execute function public.prestataires_metier_libre();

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
  new.recherche_texte := public.sans_accent(concat_ws(' | ', new.nom_entreprise, coalesce(new.metier_libre, metier), famille));
  new.recherche_zone := public.sans_accent(
    concat_ws(' | ', new.quartier, new.ville, nullif(array_to_string(new.zones_intervention, ' | '), '')));
  return new;
end;
$$;

-- Changer de métier libre retire le badge, comme changer de métier.
create or replace function public.prestataires_prevent_self_verification()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if auth.role() = 'service_role' or current_user not in ('authenticated', 'anon')
     or public.a_la_permission('providers.validate') then
    return new;
  end if;
  -- Retirer soi-même son badge après un changement d'identité est permis ;
  -- se l'attribuer ou le conserver indûment ne l'est pas.
  if new.verifie is not true
     and (new.nom_entreprise is distinct from old.nom_entreprise
          or new.category_id is distinct from old.category_id
          or new.metier_libre is distinct from old.metier_libre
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

create or replace function public.rechercher_prestataires(
  terme text default null, zone text default null, region text default null, jour date default null,
  budget_max integer default null, note_min numeric default null, dispo_seulement boolean default false,
  limite integer default 20, urgence boolean default false, categorie uuid default null
)
returns table (id uuid, nom_entreprise text, quartier text, ville text, a_partir_de_fcfa integer, metier text,
               note_moyenne numeric, nb_avis bigint, etat_jour text, photo text, region text, slug text)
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
           p.photos[1] as photo, p.region, coalesce(p.metier_libre, m.label) as metier, p.slug,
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
      and (rechercher_prestataires.categorie is null
           or m.id = rechercher_prestataires.categorie or m.parent_id = rechercher_prestataires.categorie)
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
         e.note_moyenne, e.nb_avis, e.etat_jour, e.photo, e.region, e.slug
  from evalues e
  where (not coalesce(rechercher_prestataires.dispo_seulement, false) or e.etat_jour = 'libre')
  order by (e.etat_jour is null or e.etat_jour = 'libre') desc,
           e.note_moyenne desc nulls last,
           e.nb_avis desc,
           e.verifie_at asc
  limit least(greatest(coalesce(rechercher_prestataires.limite, 20), 1), 50);
$$;

-- ─── 5. Téléphone portable à l'inscription ───────────────────────────────────
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  requested_role text := new.raw_user_meta_data ->> 'role';
  nom text := nullif(left(btrim(new.raw_user_meta_data ->> 'nom_complet'), 120), '');
  version text := new.raw_user_meta_data ->> 'conditions';
  acceptee boolean := version ~ '^[0-9]{1,2}\.[0-9]{1,2}$';
  tel text := regexp_replace(coalesce(new.raw_user_meta_data ->> 'telephone', ''), '[^0-9+]', '', 'g');
begin
  insert into public.profils (id, role, nom_complet, conditions_version, conditions_acceptees_le)
  values (
    new.id,
    case
      when requested_role in ('client', 'prestataire') then requested_role
      else 'client'
    end,
    nom,
    case when acceptee then version end,
    case when acceptee then now() end
  );
  -- Format international (« +221771234567 ») ; un numéro mal formé est ignoré, pas bloquant.
  if tel ~ '^\+[0-9]{8,15}$' then
    insert into public.profils_contact (profil_id, telephone) values (new.id, tel)
    on conflict (profil_id) do update set telephone = excluded.telephone, updated_at = now();
  end if;
  return new;
end;
$$;
