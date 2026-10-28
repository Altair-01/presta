-- D4 (décision du 27/10/2026, docs/product/06) : l'adresse précise du client ne part plus chez le
-- prestataire dès la demande. Migration A : la règle, pour les demandes à venir. Les demandes déjà
-- enregistrées sont reprises à part (migration B, 20261028140000), à valider avant la production.
--
-- Avant confirmation, le prestataire voit la zone (quartier, commune) ; après, l'adresse. Le client
-- peut la partager plus tôt (case « partager mon adresse dès la demande »), quand le service le
-- demande (dépannage, devis sur place).
--
-- Où l'adresse entrait : `reservations.lieu` (texte libre) et la réponse aux questions de type
-- « lieu » des modèles de métier (`reponses`, `reponses_libellees`) ; d'où elle ressortait : le premier
-- message du fil (`notifier_reservation`), l'e-mail de nouvelle demande (`details_reservation`), le
-- dossier de clôture (`cloturer`, après confirmation : légitime) et l'administration.
--
-- Compatibilité avec les builds distribuées (≤ 27), qui écrivent l'adresse dans `lieu` et la lisent
-- dans `lieu` :
--   * à l'insertion, `lieu` et les réponses « lieu » sont rangés dans `reservations_adresses` (privée),
--     et `lieu` prend la zone si la build l'envoie (`zone`), sinon reste vide ;
--   * à la confirmation, `lieu` reprend l'adresse : une build ≤ 27 la montre alors, comme avant ;
--   * avant, elle montre la zone (nouvelles builds) ou rien (anciennes) : c'est le but.

-- ─── Colonnes envoyées par les nouvelles builds ──────────────────────────────
alter table public.reservations add column if not exists zone text;
alter table public.reservations drop constraint if exists reservations_zone_check;
alter table public.reservations add constraint reservations_zone_check check (zone is null or char_length(zone) <= 120);
alter table public.reservations add column if not exists partage_adresse boolean not null default false;
comment on column public.reservations.zone is
  'Quartier ou commune, visible du prestataire dès la demande (D4, 28/10/2026).';
comment on column public.reservations.partage_adresse is
  'Le client partage son adresse précise dès la demande (sinon, à la confirmation).';

-- ─── Table privée ─────────────────────────────────────────────────────────────
-- Une adresse par réservation ; pour une série, celle de la première date (serie_id) vaut pour toutes.
-- Clé étrangère différée : la ligne est écrite pendant l'insertion de la réservation.
create table if not exists public.reservations_adresses (
  reservation_id uuid primary key references public.reservations (id) on delete cascade deferrable initially deferred,
  adresse text not null check (char_length(adresse) between 1 and 200),
  partage_anticipe boolean not null default false,
  cree_le timestamptz not null default now()
);
comment on table public.reservations_adresses is
  'Adresse précise du client (D4) : le client la lit toujours ; le prestataire après confirmation, ou plus tôt si le client l''a partagée.';
alter table public.reservations_adresses enable row level security;
revoke all on public.reservations_adresses from public, anon, authenticated, service_role;
grant select on public.reservations_adresses to authenticated;
grant select, insert, update, delete on public.reservations_adresses to service_role;

/** Qui peut lire l'adresse d'une réservation (première date d'une série). */
create or replace function public.peut_lire_adresse(reservation uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.reservations r
      join public.reservations_adresses a on a.reservation_id = r.id
     where r.id = peut_lire_adresse.reservation
       and (r.client_id = auth.uid()
            or (exists (select 1 from public.prestataires p where p.id = r.prestataire_id and p.profil_id = auth.uid())
                and (a.partage_anticipe or r.statut in ('confirmee', 'terminee')))
            or public.a_la_permission('bookings.read'))
  );
$$;
revoke all on function public.peut_lire_adresse(uuid) from public, anon;
grant execute on function public.peut_lire_adresse(uuid) to authenticated;

drop policy if exists adresses_lecture on public.reservations_adresses;
create policy adresses_lecture on public.reservations_adresses
  for select to authenticated using (public.peut_lire_adresse(reservation_id));

-- ─── À l'insertion : l'adresse va dans la table privée ───────────────────────
-- Nommé pour passer après `reservations_a_prestation` (qui recopie les réponses et les libellés) et
-- avant `reservations_b_serie`.
create or replace function public.reservations_adresse_privee()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  adresse text := nullif(btrim(new.lieu), '');
  champ jsonb;
  valeur text;
begin
  -- Réponses aux questions « lieu » du modèle : retirées des réponses et des libellés.
  if new.prestation_id is not null then
    for champ in
      select c from public.prestations p, jsonb_array_elements(p.champs) c
       where p.id = new.prestation_id and c ->> 'type' = 'lieu'
    loop
      valeur := nullif(btrim(new.reponses ->> (champ ->> 'cle')), '');
      if valeur is not null then
        adresse := coalesce(adresse, valeur);
        new.reponses := new.reponses - (champ ->> 'cle');
        new.reponses_libellees := coalesce((
          select jsonb_agg(l) from jsonb_array_elements(new.reponses_libellees) l
           where l ->> 'libelle' is distinct from champ ->> 'libelle'), '[]'::jsonb);
      end if;
    end loop;
  end if;

  -- Dates suivantes d'une série : la zone et le partage de la première.
  if new.serie_rang is not null and new.serie_rang > 1 then
    select r.zone, r.partage_adresse into new.zone, new.partage_adresse
      from public.reservations r where r.id = new.serie_id;
  end if;

  new.zone := nullif(btrim(new.zone), '');
  new.lieu := new.zone;
  if adresse is not null then
    insert into public.reservations_adresses (reservation_id, adresse, partage_anticipe)
    values (new.id, left(adresse, 200), new.partage_adresse)
    on conflict (reservation_id) do update set adresse = excluded.adresse, partage_anticipe = excluded.partage_anticipe;
  end if;
  return new;
end;
$$;
revoke all on function public.reservations_adresse_privee() from public, anon, authenticated;

drop trigger if exists reservations_b_adresse on public.reservations;
create trigger reservations_b_adresse before insert on public.reservations
  for each row execute function public.reservations_adresse_privee();

-- ─── À la confirmation : `lieu` reprend l'adresse (builds ≤ 27 comprises) ────
-- Après `reservations_update_guard` (ordre alphabétique) : la garde voit l'ancienne valeur.
create or replace function public.reservations_adresse_confirmee()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  adresse text;
begin
  if new.statut = 'confirmee' and old.statut is distinct from 'confirmee' then
    select a.adresse into adresse from public.reservations_adresses a
     where a.reservation_id = coalesce(new.serie_id, new.id);
    if adresse is not null then
      new.lieu := adresse;
    end if;
  end if;
  return new;
end;
$$;
revoke all on function public.reservations_adresse_confirmee() from public, anon, authenticated;

drop trigger if exists reservations_zz_adresse on public.reservations;
create trigger reservations_zz_adresse before update of statut on public.reservations
  for each row execute function public.reservations_adresse_confirmee();

/** L'adresse d'une réservation si on a le droit de la lire, null sinon (série : la première date). */
create or replace function public.adresse_reservation(reservation uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select a.adresse from public.reservations r
    join public.reservations_adresses a on a.reservation_id = coalesce(r.serie_id, r.id)
   where r.id = adresse_reservation.reservation and public.peut_lire_adresse(a.reservation_id);
$$;
revoke all on function public.adresse_reservation(uuid) from public, anon;
grant execute on function public.adresse_reservation(uuid) to authenticated;
