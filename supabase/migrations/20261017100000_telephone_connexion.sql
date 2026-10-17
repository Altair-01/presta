-- Numéro de portable obligatoire et connexion par numéro + mot de passe (17/10/2026).
--
-- Tant qu'aucun fournisseur SMS n'est actif, le numéro est déclaré, pas vérifié : on le veut
-- bien formé et unique (un compte par numéro), pour qu'il désigne un seul compte à la connexion.
-- La connexion par numéro passe par la fonction `connexion-telephone` (clé de service), qui lit
-- l'adresse du compte ici puis laisse Supabase Auth contrôler le mot de passe et le CAPTCHA :
-- l'adresse ne sort jamais vers le client.

-- ─── 1. Format et unicité ────────────────────────────────────────────────────
-- `not valid` : les numéros déjà écrits ne bloquent pas la migration (aucun en production le
-- 17/10, tous gardés au format international par handle_new_user) ; toute écriture nouvelle passe.
alter table public.profils_contact drop constraint if exists profils_contact_telephone_format;
alter table public.profils_contact add constraint profils_contact_telephone_format
  check (telephone is null or telephone ~ '^\+[1-9][0-9]{7,14}$') not valid;

create unique index if not exists profils_contact_telephone_unique
  on public.profils_contact (telephone) where telephone is not null;

-- ─── 2. Inscription : un numéro déjà pris n'empêche pas de créer le compte ────
-- Sans cela, l'inscription échouerait sur une erreur de base illisible. Le numéro est alors
-- ignoré ; l'application et le site le redemandent à la connexion (numéro obligatoire), avec un
-- message clair. Seule la partie téléphone change par rapport à 20261013120000.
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
  -- Format international (« +221771234567 ») ; un numéro mal formé ou déjà pris est ignoré.
  if tel ~ '^\+[1-9][0-9]{7,14}$'
     and not exists (select 1 from public.profils_contact c where c.telephone = tel) then
    insert into public.profils_contact (profil_id, telephone) values (new.id, tel)
    on conflict (profil_id) do update set telephone = excluded.telephone, updated_at = now();
  end if;
  return new;
end;
$$;

-- ─── 3. Numéro vérifié par SMS : il reprend sa place ──────────────────────────
-- Quelqu'un peut déclarer le numéro d'un autre (rien ne le vérifie sans SMS). Celui qui prouve
-- le numéro par code l'emporte : la déclaration non vérifiée est retirée de l'autre compte,
-- qui devra en donner un autre.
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
  update public.profils_contact
     set telephone = null, telephone_verifie_le = null, updated_at = now()
   where telephone = numero and profil_id <> new.id;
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

-- ─── 4. Connexion par numéro ──────────────────────────────────────────────────
-- Réservée à la clé de service (fonction `connexion-telephone`) : appelée par l'API publique,
-- elle donnerait l'adresse e-mail de quiconque à partir de son numéro.
create or replace function public.email_par_telephone(numero text)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select u.email
    from public.profils_contact c
    join auth.users u on u.id = c.profil_id
   where c.telephone = numero
     and u.email is not null
     and u.email not like '%@supprime.invalid'
   limit 1;
$$;
revoke all on function public.email_par_telephone(text) from public, anon, authenticated;
grant execute on function public.email_par_telephone(text) to service_role;
