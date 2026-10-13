-- Vérification d'identité « vérifier, puis effacer », et NINEA / RCCM réservés à l'équipe
-- (13/10/2026, réduction du dossier CDP).
--
-- 1. Les pièces d'identité (recto, verso, selfie) et le scan du registre ne sont gardés que le
--    temps du contrôle : effacés dès la décision de l'équipe (validée ou à corriger), au plus
--    tard 30 jours après leur dépôt si personne n'a décidé. Il reste une attestation (mode de
--    contrôle, type de pièce, auteur, date) dans le dossier et au journal, jamais le document.
-- 2. Le selfie n'est plus demandé (il rapprochait le contrôle des données biométriques). Les
--    versions installées qui en envoient encore un ne sont pas bloquées : il est effacé avec
--    le reste.
-- 3. Un contrôle peut se faire sans document : par téléphone ou appel vidéo, sans
--    enregistrement (`identite_mode`).
-- 4. NINEA et RCCM : déclarés par le prestataire, lus et vérifiés par l'équipe seule. Ils
--    ouvriront l'acompte en ligne (lot B, `acompte_possible`), sans lequel le paiement se règle
--    hors plateforme.
--
-- Les fichiers : une ligne de pièce effacée rend aussitôt son fichier illisible par l'équipe
-- (règle de lecture du stockage) ; le fichier lui-même part par l'API du stockage
-- (`fichiers_a_effacer`, vidée par la fonction `admin-actions`, action `purger_fichiers`) — la
-- base n'a pas le droit d'effacer un objet du stockage directement.

-- ---------------------------------------------------------------------------
-- File des fichiers à effacer du stockage.
-- ---------------------------------------------------------------------------
create table if not exists public.fichiers_a_effacer (
  id bigint generated always as identity primary key,
  bucket text not null check (bucket in ('verifications')),
  chemin text not null check (char_length(chemin) <= 400),
  depuis timestamptz not null default now(),
  unique (bucket, chemin)
);

comment on table public.fichiers_a_effacer is
  'Fichiers du stockage dont la ligne a été effacée, en attente de suppression par l''API du stockage.';

alter table public.fichiers_a_effacer enable row level security;
revoke all on public.fichiers_a_effacer from public, anon, authenticated;
grant select, delete on public.fichiers_a_effacer to service_role;

-- ---------------------------------------------------------------------------
-- Attestation de contrôle, dans le dossier.
-- ---------------------------------------------------------------------------
alter table public.verifications
  add column if not exists identite_mode text
    check (identite_mode is null or identite_mode in ('document', 'telephone', 'visio')),
  add column if not exists identite_piece text
    check (identite_piece is null or identite_piece in ('cni', 'passeport', 'carte_cedeao', 'permis', 'autre')),
  add column if not exists pieces_effacees_le timestamptz;

comment on column public.verifications.identite_mode is
  'Comment l''identité a été contrôlée : sur document (effacé ensuite), par téléphone ou appel vidéo (sans enregistrement).';
comment on column public.verifications.pieces_effacees_le is
  'Date à laquelle les pièces d''identité et le scan du registre ont été effacés.';

-- ---------------------------------------------------------------------------
-- Effacer les pièces d'identité d'une fiche.
-- ---------------------------------------------------------------------------
create or replace function public.effacer_pieces_identite(fiche uuid)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  n integer;
begin
  with retirees as (
    delete from public.pieces_verification
     where prestataire_id = fiche
       and type in ('identite_recto', 'identite_verso', 'selfie', 'registre')
    returning chemin
  )
  insert into public.fichiers_a_effacer (bucket, chemin)
  select 'verifications', chemin from retirees
  on conflict (bucket, chemin) do nothing;
  get diagnostics n = row_count;
  if n > 0 then
    update public.verifications set pieces_effacees_le = now() where prestataire_id = fiche;
  end if;
  return n;
end;
$$;

revoke all on function public.effacer_pieces_identite(uuid) from public, anon, authenticated;

-- À la décision de l'équipe, quelle qu'elle soit.
create or replace function public.verification_effacer_a_la_decision()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.effacer_pieces_identite(new.prestataire_id);
  return new;
end;
$$;

revoke all on function public.verification_effacer_a_la_decision() from public, anon, authenticated;

drop trigger if exists verifications_effacer_pieces on public.verifications;
create trigger verifications_effacer_pieces
  after update of statut on public.verifications
  for each row
  when (old.statut = 'soumise' and new.statut in ('validee', 'refusee'))
  execute function public.verification_effacer_a_la_decision();

-- Au plus tard 30 jours après le dépôt. Un dossier soumis dont les pièces expirent repasse en
-- brouillon : le prestataire est prévenu qu'il doit les déposer de nouveau.
create or replace function public.expirer_pieces_identite()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  total integer := 0;
  fiche record;
  langue text;
begin
  for fiche in
    select distinct pv.prestataire_id, p.profil_id
      from public.pieces_verification pv
      join public.prestataires p on p.id = pv.prestataire_id
     where pv.type in ('identite_recto', 'identite_verso', 'selfie', 'registre')
       and pv.created_at < now() - interval '30 days'
  loop
    total := total + public.effacer_pieces_identite(fiche.prestataire_id);
    if exists (select 1 from public.verifications where prestataire_id = fiche.prestataire_id and statut = 'soumise') then
      update public.verifications set statut = 'brouillon' where prestataire_id = fiche.prestataire_id;
      langue := public.langue_de(fiche.profil_id);
      perform public.pousser(fiche.profil_id,
        public.selon_langue(langue, 'Dossier à redéposer', 'Please resubmit your documents'),
        public.selon_langue(langue,
          'Vos pièces d''identité ont été effacées après 30 jours sans examen. Déposez-les de nouveau.',
          'Your ID documents were deleted after 30 days without review. Please upload them again.'),
        jsonb_build_object('type', 'verification'));
    end if;
  end loop;
  return total;
end;
$$;

revoke all on function public.expirer_pieces_identite() from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname = 'expiration-pieces-identite';
select cron.schedule('expiration-pieces-identite', '17 3 * * *', $$select public.expirer_pieces_identite()$$);

-- L'équipe ne lit plus un fichier dont la pièce a été effacée (le propriétaire garde l'accès
-- à son propre dossier, le temps que le fichier parte).
drop policy if exists "verifications_lecture" on storage.objects;
create policy "verifications_lecture"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'verifications'
    and (
      (storage.foldername(name))[1] = public.ma_fiche()::text
      -- Règle du 08/10 (consultation journalisée) gardée, plus : la pièce existe encore.
      or (public.a_la_permission('providers.read') and public.piece_consultee(name)
          and exists (select 1 from public.pieces_verification pv where pv.chemin = name))
    )
  );

-- ---------------------------------------------------------------------------
-- Soumettre : recto et verso suffisent (plus de selfie).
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
    from unnest(array['identite_recto', 'identite_verso']) t
   where not exists (select 1 from public.pieces_verification where prestataire_id = fiche and type = t);
  if manquantes is not null then
    raise exception 'Pièces manquantes : %', array_to_string(manquantes, ', ')
      using errcode = 'P0001', hint = 'pieces_manquantes';
  end if;

  insert into public.verifications (prestataire_id, statut, soumise_le)
  values (fiche, 'soumise', now())
  on conflict (prestataire_id) do update
    set statut = 'soumise', soumise_le = now(), motif_refus = null, examinee_le = null, examinee_par = null,
        identite_mode = null, identite_piece = null, pieces_effacees_le = null;
end;
$$;
revoke all on function public.soumettre_verification() from public, anon;
grant execute on function public.soumettre_verification() to authenticated;

-- ---------------------------------------------------------------------------
-- Examiner : la validation dit comment l'identité a été contrôlée (attestation).
-- ---------------------------------------------------------------------------
drop function if exists public.examiner_verification(uuid, boolean, text);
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
begin
  if not public.a_la_permission('providers.validate') then
    raise exception 'Non autorisé' using errcode = 'P0001', hint = 'non_autorise';
  end if;
  select * into fiche from public.prestataires where id = prestataire;
  if not exists (select 1 from public.verifications where prestataire_id = prestataire and statut = 'soumise') then
    raise exception 'Aucun dossier en attente d''examen' using errcode = 'P0001', hint = 'rien_a_examiner';
  end if;
  langue := public.langue_de(fiche.profil_id);

  if valider then
    mode := coalesce(nullif(mode, ''), 'document');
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
    -- L'attestation : ce qui a été contrôlé et comment, jamais le document.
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

-- Les dossiers déjà tranchés : leurs pièces d'identité partent maintenant.
select public.effacer_pieces_identite(v.prestataire_id)
  from public.verifications v
 where v.statut in ('validee', 'refusee');

-- ---------------------------------------------------------------------------
-- NINEA / RCCM : déclarés par le prestataire, lisibles par l'équipe seule.
-- ---------------------------------------------------------------------------
create table if not exists public.prestataires_entreprise (
  prestataire_id uuid primary key references public.prestataires (id) on delete cascade,
  -- NINEA : 7 à 9 chiffres, éventuellement suivis du code de 3 caractères (COFI).
  ninea text check (ninea is null or ninea ~ '^[0-9]{7,9}( ?[0-9A-Z]{3})?$'),
  -- RCCM : « SN-DKR-2020-A-12345 » (séparateurs souples).
  rccm text check (rccm is null or (char_length(rccm) <= 40 and rccm ~ '^SN[- .]?[A-Z]{2,4}[- .]?[0-9]{4}[- .]?[A-Z][- .]?[0-9]{1,7}$')),
  verifie_le timestamptz,
  verifie_par uuid references public.profils (id) on delete set null,
  modifie_le timestamptz not null default now(),
  check (ninea is not null or rccm is not null)
);

comment on table public.prestataires_entreprise is
  'NINEA et RCCM d''un prestataire. Aucune lecture par l''API : le prestataire écrit par declarer_entreprise, l''équipe lit par admin_entreprise.';

alter table public.prestataires_entreprise enable row level security;
revoke all on public.prestataires_entreprise from public, anon, authenticated;

-- Le prestataire déclare (ou retire) ses numéros. Une modification annule la vérification.
create or replace function public.declarer_entreprise(ninea text, rccm text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  fiche uuid := public.ma_fiche();
  n text := nullif(upper(btrim(coalesce(ninea, ''))), '');
  r text := nullif(upper(btrim(coalesce(rccm, ''))), '');
begin
  if fiche is null then
    raise exception 'Créez d''abord votre fiche' using errcode = 'P0001', hint = 'sans_fiche';
  end if;
  if n is not null and n !~ '^[0-9]{7,9}( ?[0-9A-Z]{3})?$' then
    raise exception 'NINEA invalide' using errcode = 'P0001', hint = 'ninea_invalide';
  end if;
  if r is not null and (char_length(r) > 40 or r !~ '^SN[- .]?[A-Z]{2,4}[- .]?[0-9]{4}[- .]?[A-Z][- .]?[0-9]{1,7}$') then
    raise exception 'RCCM invalide' using errcode = 'P0001', hint = 'rccm_invalide';
  end if;

  if n is null and r is null then
    delete from public.prestataires_entreprise where prestataire_id = fiche;
    return;
  end if;

  insert into public.prestataires_entreprise (prestataire_id, ninea, rccm)
  values (fiche, n, r)
  on conflict (prestataire_id) do update
    set ninea = excluded.ninea,
        rccm = excluded.rccm,
        modifie_le = now(),
        verifie_le = case
          when prestataires_entreprise.ninea is not distinct from excluded.ninea
           and prestataires_entreprise.rccm is not distinct from excluded.rccm
          then prestataires_entreprise.verifie_le end,
        verifie_par = case
          when prestataires_entreprise.ninea is not distinct from excluded.ninea
           and prestataires_entreprise.rccm is not distinct from excluded.rccm
          then prestataires_entreprise.verifie_par end;
end;
$$;
revoke all on function public.declarer_entreprise(text, text) from public, anon;
grant execute on function public.declarer_entreprise(text, text) to authenticated;

-- Ce que le prestataire voit de sa déclaration : qu'elle existe et si elle est vérifiée, pas
-- les numéros.
create or replace function public.mon_entreprise()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'ninea_declare', coalesce((select e.ninea is not null from public.prestataires_entreprise e where e.prestataire_id = public.ma_fiche()), false),
    'rccm_declare', coalesce((select e.rccm is not null from public.prestataires_entreprise e where e.prestataire_id = public.ma_fiche()), false),
    'verifie', coalesce((select e.verifie_le is not null from public.prestataires_entreprise e where e.prestataire_id = public.ma_fiche()), false)
  );
$$;
revoke all on function public.mon_entreprise() from public, anon;
grant execute on function public.mon_entreprise() to authenticated;

-- L'équipe lit les numéros ; chaque lecture est journalisée.
create or replace function public.admin_entreprise(prestataire uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  e public.prestataires_entreprise;
begin
  perform public.exiger('providers.read');
  select * into e from public.prestataires_entreprise where prestataire_id = prestataire;
  if not found then
    return null;
  end if;
  perform public.journaliser('entreprise.consulter', 'prestataire', prestataire::text, null, null);
  return jsonb_build_object('ninea', e.ninea, 'rccm', e.rccm, 'verifie_le', e.verifie_le, 'modifie_le', e.modifie_le);
end;
$$;
revoke all on function public.admin_entreprise(uuid) from public, anon;
grant execute on function public.admin_entreprise(uuid) to authenticated;

create or replace function public.admin_verifier_entreprise(prestataire uuid, valide boolean, raison text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  avant timestamptz;
begin
  perform public.exiger('providers.validate');
  select verifie_le into avant from public.prestataires_entreprise where prestataire_id = prestataire;
  if not found then
    raise exception 'Aucun NINEA ni RCCM déclaré' using errcode = 'P0001', hint = 'rien_a_verifier';
  end if;
  update public.prestataires_entreprise
     set verifie_le = case when valide then now() end,
         verifie_par = case when valide then auth.uid() end
   where prestataire_id = prestataire;
  perform public.journaliser(case when valide then 'entreprise.verifier' else 'entreprise.retirer_verification' end,
    'prestataire', prestataire::text,
    jsonb_build_object('verifie', avant is not null), jsonb_build_object('verifie', valide),
    nullif(left(btrim(coalesce(raison, '')), 500), ''));
end;
$$;
revoke all on function public.admin_verifier_entreprise(uuid, boolean, text) from public, anon;
grant execute on function public.admin_verifier_entreprise(uuid, boolean, text) to authenticated;

-- Droit à l'acompte en ligne (lot B) : NINEA ou RCCM vérifié par l'équipe. Interne au serveur.
create or replace function public.acompte_possible(prestataire uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.prestataires_entreprise
     where prestataire_id = prestataire and verifie_le is not null
  );
$$;
revoke all on function public.acompte_possible(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Anonymisation d'un compte : les numéros partent avec le reste.
-- ---------------------------------------------------------------------------
create or replace function public.anonymiser_compte(personne uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  fiche uuid;
begin
  select p.id into fiche from public.prestataires p where p.profil_id = personne;

  update public.profils set nom_complet = 'Compte supprimé', avatar_url = null where id = personne;
  delete from public.profils_contact where profil_id = personne;
  delete from public.favoris where profil_id = personne;
  delete from public.appareils where profil_id = personne;
  delete from public.notifications where destinataire_id = personne;

  if fiche is not null then
    -- Retirée de la recherche (plus vérifiée) et vidée de ce qui l'identifie.
    update public.prestataires
       set nom_entreprise = 'Compte supprimé', description = null, ville = null, quartier = null,
           cover_image_url = null, photos = '{}', zones_intervention = '{}',
           a_partir_de_fcfa = null, verifie = false, verifie_at = null
     where id = fiche;
    update public.prestations set actif = false where prestataire_id = fiche;
    delete from public.disponibilites where prestataire_id = fiche;
    delete from public.disponibilites_hebdo where prestataire_id = fiche;
    delete from public.favoris where prestataire_id = fiche;
    delete from public.pieces_verification where prestataire_id = fiche;
    delete from public.verifications where prestataire_id = fiche;
    delete from public.prestataires_entreprise where prestataire_id = fiche;
  end if;
end;
$$;
revoke all on function public.anonymiser_compte(uuid) from public, anon, authenticated;
grant execute on function public.anonymiser_compte(uuid) to service_role;
