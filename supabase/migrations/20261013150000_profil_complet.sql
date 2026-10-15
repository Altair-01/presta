-- Module de profil (13/10/2026).
--
-- 1. Identité : prénom, nom, nom d'affichage, biographie, ville et région, photo et bannière.
--    `nom_complet` reste la source de vérité du nom lu ailleurs (conversations, demandes,
--    notifications) : il est recomposé à partir du prénom et du nom. Une version installée qui
--    écrit encore `nom_complet` directement voit ses deux parties recalculées.
-- 2. Photos du profil : bucket public `profils`, un dossier par personne (le nom du dossier porte
--    l'autorisation, comme pour les fiches) ; la base refuse toute URL qui ne désigne pas un
--    fichier de ce dossier. Jamais de pièce d'identité ici (bucket privé `verifications`).
-- 3. Téléphone vérifié : le changement de numéro passe par Supabase Auth (code SMS,
--    `phone_change`) ; une fois le code validé, un déclencheur sur `auth.users` recopie le numéro
--    dans `profils_contact` avec sa date de vérification, et prévient la personne. Unicité tenue
--    par Supabase Auth (un numéro, un compte). Aucun code n'est stocké par l'application.
-- 4. Préférences : e-mails liés aux réservations (désactivables), en plus du push.
-- 5. Mes données : demande d'accès / d'export ou de suppression depuis l'application, traitée
--    par l'équipe dans la file existante (`demandes_donnees`).

-- ─── 1. Identité ─────────────────────────────────────────────────────────────
alter table public.profils
  add column if not exists prenom text check (prenom is null or char_length(prenom) between 1 and 60),
  add column if not exists nom text check (nom is null or char_length(nom) between 1 and 60),
  add column if not exists nom_affichage text check (nom_affichage is null or char_length(nom_affichage) between 2 and 40),
  add column if not exists bio text check (bio is null or char_length(bio) <= 500),
  add column if not exists ville text check (ville is null or char_length(ville) <= 80),
  add column if not exists region text references public.regions (code) on delete set null,
  add column if not exists banniere_url text check (banniere_url is null or char_length(banniere_url) <= 500);

-- Parties du nom tirées du nom actuel : le premier mot, puis le reste.
update public.profils
   set prenom = nullif(split_part(btrim(nom_complet), ' ', 1), ''),
       nom = nullif(btrim(substr(btrim(nom_complet), char_length(split_part(btrim(nom_complet), ' ', 1)) + 1)), '')
 where nom_complet is not null and prenom is null and nom_complet <> 'Compte supprimé';

create or replace function public.photo_de_son_profil(url text, proprietaire uuid)
returns boolean
language sql
immutable
set search_path = public
as $$
  select url is null or url ~ ('^(https://cvqzuwkmphngmutdpule\.supabase\.co|http://(127\.0\.0\.1|10\.0\.2\.2):54321)'
           || '/storage/v1/object/public/profils/' || proprietaire::text || '/[A-Za-z0-9_-]{16,64}\.(jpg|jpeg|png|webp)$');
$$;

create or replace function public.profils_identite()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.prenom := nullif(btrim(new.prenom), '');
  new.nom := nullif(btrim(new.nom), '');
  new.nom_affichage := nullif(btrim(new.nom_affichage), '');
  new.bio := nullif(btrim(new.bio), '');
  new.ville := nullif(btrim(new.ville), '');

  if tg_op = 'UPDATE' and (new.prenom is distinct from old.prenom or new.nom is distinct from old.nom) then
    -- Le prénom ou le nom a changé : le nom complet suit.
    new.nom_complet := nullif(left(btrim(concat_ws(' ', new.prenom, new.nom)), 120), '');
  elsif tg_op = 'UPDATE' and new.nom_complet is distinct from old.nom_complet and new.nom_complet is not null then
    -- Écrit directement (version ancienne de l'appli, anonymisation) : on en retire les parties.
    new.prenom := nullif(split_part(btrim(new.nom_complet), ' ', 1), '');
    new.nom := nullif(btrim(substr(btrim(new.nom_complet), char_length(split_part(btrim(new.nom_complet), ' ', 1)) + 1)), '');
  elsif tg_op = 'INSERT' and new.prenom is null and new.nom_complet is not null then
    new.prenom := nullif(split_part(btrim(new.nom_complet), ' ', 1), '');
    new.nom := nullif(btrim(substr(btrim(new.nom_complet), char_length(split_part(btrim(new.nom_complet), ' ', 1)) + 1)), '');
  end if;

  if not public.photo_de_son_profil(new.avatar_url, new.id) then
    raise exception 'Photo de profil invalide' using errcode = 'P0001', hint = 'photo_invalide';
  end if;
  if not public.photo_de_son_profil(new.banniere_url, new.id) then
    raise exception 'Bannière invalide' using errcode = 'P0001', hint = 'photo_invalide';
  end if;
  return new;
end;
$$;
revoke all on function public.profils_identite() from public, anon, authenticated;

-- « a » : avant les autres déclencheurs de profils (ordre alphabétique).
drop trigger if exists profils_a_identite on public.profils;
create trigger profils_a_identite
  before insert or update on public.profils
  for each row execute function public.profils_identite();

-- Les anciennes URL d'avatar (jamais posées par l'interface) qui ne passeraient pas le contrôle.
update public.profils set avatar_url = null where not public.photo_de_son_profil(avatar_url, id);

grant update (prenom, nom, nom_affichage, bio, ville, region, banniere_url) on public.profils to authenticated;

-- ─── 2. Bucket des photos de profil ──────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('profils', 'profils', true, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "profils_lecture_proprietaire" on storage.objects;
drop policy if exists "profils_depot_proprietaire" on storage.objects;
drop policy if exists "profils_retrait_proprietaire" on storage.objects;

-- Lecture publique par l'URL (bucket public) ; lister un dossier : son propriétaire seul.
create policy "profils_lecture_proprietaire" on storage.objects
  for select to authenticated
  using (bucket_id = 'profils' and (storage.foldername(name))[1] = auth.uid()::text);

-- Dépôt dans son dossier, sous un nom nouveau : pas de mise à jour (pas d'écrasement), le
-- remplacement est un nouveau fichier.
create policy "profils_depot_proprietaire" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'profils'
    and (storage.foldername(name))[1] = auth.uid()::text
    and name ~ ('^' || auth.uid()::text || '/[A-Za-z0-9_-]{16,64}\.(jpg|jpeg|png|webp)$')
  );

create policy "profils_retrait_proprietaire" on storage.objects
  for delete to authenticated
  using (bucket_id = 'profils' and (storage.foldername(name))[1] = auth.uid()::text);

-- ─── 3. Téléphone vérifié ────────────────────────────────────────────────────
alter table public.profils_contact
  add column if not exists telephone_verifie_le timestamptz;

comment on column public.profils_contact.telephone_verifie_le is
  'Posé par le serveur quand le numéro a été confirmé par code SMS (Supabase Auth, phone_change).';

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type = any (array[
  'nouvelle_demande', 'reservation_confirmee', 'reservation_refusee', 'demande_sans_reponse', 'prestation_terminee',
  'reservation_annulee', 'litige', 'rappel', 'prestation_declaree', 'validation_rappel', 'securite']));

create or replace function public.auth_telephone_confirme()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  numero text := '+' || ltrim(new.phone, '+');
  langue text;
begin
  insert into public.profils_contact (profil_id, telephone, telephone_verifie_le)
  values (new.id, numero, new.phone_confirmed_at)
  on conflict (profil_id) do update
    set telephone = excluded.telephone, telephone_verifie_le = excluded.telephone_verifie_le, updated_at = now();
  langue := public.langue_de(new.id);
  insert into public.notifications (destinataire_id, type, titre, corps)
  values (new.id, 'securite',
    public.selon_langue(langue, 'Numéro de téléphone changé', 'Phone number changed'),
    public.selon_langue(langue,
      'Votre numéro a été vérifié et enregistré. Si ce n''est pas vous, changez votre mot de passe et écrivez-nous.',
      'Your number was verified and saved. If this was not you, change your password and contact us.'));
  return new;
end;
$$;
revoke all on function public.auth_telephone_confirme() from public, anon, authenticated;

drop trigger if exists auth_telephone_confirme on auth.users;
create trigger auth_telephone_confirme
  after update of phone, phone_confirmed_at on auth.users
  for each row
  when (new.phone is not null and new.phone <> '' and new.phone_confirmed_at is not null
        and (old.phone is distinct from new.phone or old.phone_confirmed_at is distinct from new.phone_confirmed_at))
  execute function public.auth_telephone_confirme();

-- Le numéro déclaré à l'inscription n'est pas vérifié ; le changer depuis l'API (profils_contact)
-- retire la vérification. Seul le serveur la pose.
create or replace function public.profils_contact_verification()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' or new.telephone is distinct from old.telephone then
      new.telephone_verifie_le := null;
    else
      new.telephone_verifie_le := old.telephone_verifie_le;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.profils_contact_verification() from public, anon, authenticated;

drop trigger if exists profils_contact_verification on public.profils_contact;
create trigger profils_contact_verification
  before insert or update on public.profils_contact
  for each row execute function public.profils_contact_verification();

-- ─── 4. Préférence e-mail ─────────────────────────────────────────────────────
alter table public.preferences_notifications
  add column if not exists emails_reservations boolean not null default true;

create or replace function public.email_souhaite(personne uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select p.emails_reservations from public.preferences_notifications p where p.profil_id = personne), true);
$$;
revoke all on function public.email_souhaite(uuid) from public, anon, authenticated;

create or replace function public.envoyer_email(destinataire uuid, type text, reservation uuid, sujet text, html text, texte text)
returns void
language plpgsql
security definer
set search_path = public, net
as $$
declare
  adresse text;
  cle text;
  requete bigint;
begin
  select email into adresse from auth.users where id = destinataire;
  if not public.email_envoyable(adresse) then
    return;
  end if;
  -- Les alertes de l'équipe partent toujours ; les e-mails de réservation, selon la préférence.
  if type <> 'alerte' and not public.email_souhaite(destinataire) then
    return;
  end if;
  select decrypted_secret into cle from vault.decrypted_secrets where name = 'resend_api_key' limit 1;
  if cle is null then
    return;
  end if;
  requete := net.http_post(
    url := 'https://api.resend.com/emails',
    body := jsonb_build_object(
      'from', 'Presta Konnect <contact@prestakonnect.com>',
      'to', jsonb_build_array(adresse),
      'reply_to', 'contact@prestakonnect.com',
      'subject', sujet,
      'html', html,
      'text', texte),
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || cle)
  );
  insert into public.envois_email (destinataire_id, type, reservation_id, requete_id)
  values (destinataire, type, reservation, requete);
end;
$$;
revoke all on function public.envoyer_email(uuid, text, uuid, text, text, text) from public, anon, authenticated;

-- ─── 5. Mes données ──────────────────────────────────────────────────────────
-- Une demande ouverte par type et par personne ; l'équipe la traite (exportation, réponse).
create or replace function public.demander_mes_donnees(type text, details text default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  moi uuid := auth.uid();
  id_demande uuid;
begin
  if moi is null then
    raise exception 'Connectez-vous' using errcode = 'P0001', hint = 'non_connecte';
  end if;
  if demander_mes_donnees.type not in ('acces', 'export', 'rectification', 'opposition') then
    raise exception 'Demande inconnue' using errcode = 'P0001', hint = 'type_inconnu';
  end if;
  select d.id into id_demande from public.demandes_donnees d
   where d.profil_id = moi and d.type = demander_mes_donnees.type and d.statut in ('recue', 'en_cours');
  if found then
    return id_demande;
  end if;
  insert into public.demandes_donnees (profil_id, type, origine, echeance, details, cree_par)
  values (moi, demander_mes_donnees.type, 'application',
          current_date + public.parametre_entier('donnees.echeance_jours', 30),
          nullif(left(btrim(coalesce(details, '')), 1000), ''), moi)
  returning id into id_demande;
  return id_demande;
end;
$$;
revoke all on function public.demander_mes_donnees(text, text) from public, anon;
grant execute on function public.demander_mes_donnees(text, text) to authenticated;

-- Ce que la personne voit de ses demandes (statut, échéance), pas les notes de l'équipe.
create or replace function public.mes_demandes_donnees()
returns table (id uuid, type text, statut text, creee_le timestamptz, echeance date, reponse text)
language sql
stable
security definer
set search_path = public
as $$
  select d.id, d.type, d.statut, d.created_at, d.echeance, d.reponse
    from public.demandes_donnees d
   where d.profil_id = auth.uid()
   order by d.created_at desc
   limit 20;
$$;
revoke all on function public.mes_demandes_donnees() from public, anon;
grant execute on function public.mes_demandes_donnees() to authenticated;

-- ─── Anonymisation : les nouveaux champs partent avec le reste ───────────────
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

  update public.profils
     set nom_complet = 'Compte supprimé', avatar_url = null, banniere_url = null,
         prenom = null, nom = null, nom_affichage = null, bio = null, ville = null, region = null
   where id = personne;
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

-- Changement de numéro par SMS : masqué dans les applications tant qu'aucun fournisseur SMS n'est
-- actif dans Supabase (Authentication → Providers → Phone). Le Super Admin le passe à 1 ensuite.
insert into public.parametres (cle, valeur, libelle, section, minimum, maximum)
values ('compte.sms_actif', '0', 'Changement de numéro par SMS (1 : proposé, 0 : masqué)', 'securite', 0, 1)
on conflict (cle) do nothing;
