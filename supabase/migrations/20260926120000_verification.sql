-- Vérification des prestataires : dépôt des justificatifs, examen par l'équipe.
--
-- Le badge « vérifié » se posait à la main en base. Désormais le prestataire
-- dépose ses pièces depuis l'application et soumet son dossier ; un
-- administrateur l'examine, le valide — la fiche devient publique — ou le
-- refuse avec un motif, et le prestataire corrige puis soumet à nouveau.
--
-- Les pièces d'identité sont les données les plus sensibles de la base :
-- stockage privé, lisible par leur propriétaire et par l'équipe seulement,
-- jamais par un autre utilisateur.

-- ---------------------------------------------------------------------------
-- Le dossier : un par fiche.
-- ---------------------------------------------------------------------------
create table if not exists public.verifications (
  prestataire_id uuid primary key references public.prestataires (id) on delete cascade,
  statut text not null default 'brouillon'
    check (statut in ('brouillon', 'soumise', 'validee', 'refusee')),
  motif_refus text check (motif_refus is null or char_length(motif_refus) <= 500),
  soumise_le timestamptz,
  examinee_le timestamptz,
  examinee_par uuid references public.profils (id) on delete set null,
  created_at timestamptz not null default now()
);

comment on table public.verifications is
  'Dossier de vérification d''une fiche prestataire et son examen par l''équipe.';

create table if not exists public.pieces_verification (
  id uuid primary key default gen_random_uuid(),
  prestataire_id uuid not null references public.prestataires (id) on delete cascade,
  type text not null check (type in ('identite_recto', 'identite_verso', 'selfie', 'registre', 'realisation')),
  chemin text not null check (char_length(chemin) <= 400),
  created_at timestamptz not null default now()
);

create index if not exists pieces_verification_prestataire_idx
  on public.pieces_verification (prestataire_id, type);

comment on column public.pieces_verification.chemin is
  'Chemin dans le bucket privé « verifications » : <prestataire_id>/<fichier>.';

-- La fiche de l'utilisateur connecté, s'il en a une.
create or replace function public.ma_fiche()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select id from public.prestataires where profil_id = auth.uid();
$$;

revoke all on function public.ma_fiche() from public, anon;
grant execute on function public.ma_fiche() to authenticated;

-- Un dossier se modifie tant qu'il n'est pas entre les mains de l'équipe ou
-- déjà validé.
create or replace function public.dossier_modifiable(prestataire uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select statut in ('brouillon', 'refusee') from public.verifications where prestataire_id = prestataire),
    true
  );
$$;

revoke all on function public.dossier_modifiable(uuid) from public, anon;
grant execute on function public.dossier_modifiable(uuid) to authenticated;

alter table public.verifications enable row level security;
alter table public.pieces_verification enable row level security;

create policy "verifications_select_proprietaire_admin"
  on public.verifications for select
  to authenticated
  using (prestataire_id = public.ma_fiche() or public.is_admin());

create policy "pieces_select_proprietaire_admin"
  on public.pieces_verification for select
  to authenticated
  using (prestataire_id = public.ma_fiche() or public.is_admin());

create policy "pieces_insert_proprietaire"
  on public.pieces_verification for insert
  to authenticated
  with check (
    prestataire_id = public.ma_fiche()
    and public.dossier_modifiable(prestataire_id)
    and split_part(chemin, '/', 1) = prestataire_id::text
  );

create policy "pieces_delete_proprietaire"
  on public.pieces_verification for delete
  to authenticated
  using (prestataire_id = public.ma_fiche() and public.dossier_modifiable(prestataire_id));

grant select on public.verifications to authenticated;
grant select, insert, delete on public.pieces_verification to authenticated;

-- Au plus vingt pièces par dossier : de quoi montrer son travail, pas plus.
create or replace function public.pieces_limiter()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if (select count(*) from public.pieces_verification where prestataire_id = new.prestataire_id) >= 20 then
    raise exception 'Dossier complet : retirez une pièce avant d''en ajouter'
      using errcode = 'P0001', hint = 'trop_de_pieces';
  end if;
  return new;
end;
$$;

revoke all on function public.pieces_limiter() from public, anon, authenticated;

drop trigger if exists pieces_limite on public.pieces_verification;
create trigger pieces_limite
  before insert on public.pieces_verification
  for each row execute function public.pieces_limiter();

-- ---------------------------------------------------------------------------
-- Stockage privé.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('verifications', 'verifications', false, 10485760, array['image/jpeg', 'image/png'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "verifications_lecture" on storage.objects;
drop policy if exists "verifications_depot" on storage.objects;
drop policy if exists "verifications_retrait" on storage.objects;

create policy "verifications_lecture"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'verifications'
    and ((storage.foldername(name))[1] = public.ma_fiche()::text or public.is_admin())
  );

create policy "verifications_depot"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'verifications'
    and owner = auth.uid()
    and (storage.foldername(name))[1] = public.ma_fiche()::text
    and public.dossier_modifiable(public.ma_fiche())
  );

create policy "verifications_retrait"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'verifications'
    and (storage.foldername(name))[1] = public.ma_fiche()::text
    and public.dossier_modifiable(public.ma_fiche())
  );

-- ---------------------------------------------------------------------------
-- Push sans ligne de notification : les versions installées ne sauraient pas
-- afficher un type nouveau. Réservé au serveur.
-- ---------------------------------------------------------------------------
create or replace function public.pousser(destinataire uuid, titre text, corps text, donnees jsonb default '{}')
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
  if envois is not null then
    perform net.http_post(
      url := 'https://exp.host/--/api/v2/push/send',
      body := envois,
      headers := jsonb_build_object('Content-Type', 'application/json', 'Accept', 'application/json')
    );
  end if;
end;
$$;

revoke all on function public.pousser(uuid, text, text, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Soumettre son dossier.
-- ---------------------------------------------------------------------------
create or replace function public.soumettre_verification()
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

  select array_agg(t) into manquantes
    from unnest(array['identite_recto', 'identite_verso', 'selfie']) t
   where not exists (select 1 from public.pieces_verification where prestataire_id = fiche and type = t);
  if manquantes is not null then
    raise exception 'Pièces manquantes : %', array_to_string(manquantes, ', ')
      using errcode = 'P0001', hint = 'pieces_manquantes';
  end if;

  insert into public.verifications (prestataire_id, statut, soumise_le)
  values (fiche, 'soumise', now())
  on conflict (prestataire_id) do update
    set statut = 'soumise', soumise_le = now(), motif_refus = null, examinee_le = null, examinee_par = null;
end;
$$;

revoke all on function public.soumettre_verification() from public, anon;
grant execute on function public.soumettre_verification() to authenticated;

-- ---------------------------------------------------------------------------
-- Examiner un dossier : réservé à l'équipe.
-- ---------------------------------------------------------------------------
create or replace function public.examiner_verification(prestataire uuid, valider boolean, motif text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  fiche public.prestataires;
begin
  if not public.is_admin() then
    raise exception 'Non autorisé' using errcode = 'P0001', hint = 'non_autorise';
  end if;
  select * into fiche from public.prestataires where id = prestataire;
  if not exists (select 1 from public.verifications where prestataire_id = prestataire and statut = 'soumise') then
    raise exception 'Aucun dossier en attente d''examen' using errcode = 'P0001', hint = 'rien_a_examiner';
  end if;

  if valider then
    update public.verifications
       set statut = 'validee', examinee_le = now(), examinee_par = auth.uid(), motif_refus = null
     where prestataire_id = prestataire;
    update public.prestataires set verifie = true, verifie_at = now() where id = prestataire;
    perform public.pousser(fiche.profil_id, 'Votre fiche est vérifiée',
      fiche.nom_entreprise || ' est désormais visible des clients.',
      jsonb_build_object('type', 'verification'));
  else
    motif := nullif(left(btrim(coalesce(motif, '')), 500), '');
    if motif is null then
      raise exception 'Indiquez au prestataire ce qu''il doit corriger' using errcode = 'P0001', hint = 'motif_requis';
    end if;
    update public.verifications
       set statut = 'refusee', examinee_le = now(), examinee_par = auth.uid(), motif_refus = motif
     where prestataire_id = prestataire;
    perform public.pousser(fiche.profil_id, 'Dossier à compléter', motif,
      jsonb_build_object('type', 'verification'));
  end if;
end;
$$;

revoke all on function public.examiner_verification(uuid, boolean, text) from public, anon;
grant execute on function public.examiner_verification(uuid, boolean, text) to authenticated;

-- Les dossiers en attente, pour l'écran d'examen.
create or replace function public.dossiers_a_examiner()
returns table (
  prestataire_id uuid,
  nom_entreprise text,
  categorie text,
  ville text,
  soumise_le timestamptz,
  nb_pieces bigint
)
language sql
stable
security definer
set search_path = public
as $$
  select v.prestataire_id, p.nom_entreprise, c.label, coalesce(p.quartier, p.ville), v.soumise_le,
         (select count(*) from public.pieces_verification pv where pv.prestataire_id = v.prestataire_id)
    from public.verifications v
    join public.prestataires p on p.id = v.prestataire_id
    left join public.categories c on c.id = p.category_id
   where v.statut = 'soumise' and public.is_admin()
   order by v.soumise_le;
$$;

revoke all on function public.dossiers_a_examiner() from public, anon;
grant execute on function public.dossiers_a_examiner() to authenticated;

-- ---------------------------------------------------------------------------
-- Badge perdu (changement de nom, de métier, de région) : le dossier revient
-- au brouillon, les pièces restent, il suffit de le soumettre à nouveau.
-- ---------------------------------------------------------------------------
create or replace function public.verification_rouvrir()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.verifications set statut = 'brouillon'
   where prestataire_id = new.id and statut = 'validee';
  return new;
end;
$$;

revoke all on function public.verification_rouvrir() from public, anon, authenticated;

drop trigger if exists prestataires_verification_rouvrir on public.prestataires;
-- Pas de « update of verifie » : c'est un autre déclencheur qui retire le
-- badge, et la colonne ne figure alors pas dans la requête.
create trigger prestataires_verification_rouvrir
  after update on public.prestataires
  for each row
  when (old.verifie and not new.verifie)
  execute function public.verification_rouvrir();

-- Les fiches déjà vérifiées à la main ont un dossier validé.
insert into public.verifications (prestataire_id, statut, examinee_le)
select id, 'validee', coalesce(verifie_at, now()) from public.prestataires where verifie
on conflict (prestataire_id) do nothing;
