-- Revue externe du 28/10/2026 : PK-14 et PK-10 (adresse du client, D4, dans une série).
--
-- Règle (inchangée, précisée) : une série n'a qu'une adresse, rangée sur sa première date
-- (`reservations_adresses.reservation_id` = `serie_id`) ; chaque date la lit là.
--
-- PK-14 — les dates suivantes recevaient leur propre ligne d'adresse contenant… la zone. Elles sont
-- créées par `reservations_creer_serie` avec le `lieu` de la première date, que le déclencheur venait
-- de remplacer par la zone (« Mermoz ») ; le même déclencheur, sur chaque date suivante, prenait ce
-- `lieu` pour une adresse précise. Ces lignes n'étaient jamais lues (les lectures passent par la
-- première date) mais faussaient la table. Désormais, une date suivante (rang > 1) n'écrit jamais
-- d'adresse : elle reprend la zone et le partage de la première, et son `lieu` est la zone.
-- Lignes déjà écrites : script séparé `scripts/pk14-adresses-series.sql` (aperçu, sauvegarde,
-- journal, contrôles), à lancer à part ; en production la table n'existe pas encore (D4 non poussé).
--
-- PK-10 — le droit de lire l'adresse se jugeait sur la PREMIÈRE date (son statut). Si elle n'était
-- plus confirmée (annulée seule par l'équipe ; demain expirée, D2) alors qu'une date suivante l'était,
-- le prestataire ne lisait plus l'adresse d'une prestation confirmée. Désormais :
--   * `adresse_reservation(id)` juge la date consultée : son client ; son prestataire si CETTE date
--     est confirmée ou terminée, ou si le client a partagé l'adresse dès la demande ; l'équipe
--     (`bookings.read`). Une date en attente ne donne rien au prestataire, même si une autre l'est ;
--   * la règle d'accès de la table (lecture directe de la ligne de la série) admet le prestataire dès
--     qu'UNE date de la série est confirmée ou terminée — l'adresse est la même, et déjà dans le
--     `lieu` de cette date confirmée.
-- Signatures inchangées.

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
  -- Date suivante d'une série : rien à ranger, l'adresse est celle de la première date. Son `lieu`
  -- (recopié de la première, déjà réduit à la zone) n'est PAS une adresse.
  if new.serie_rang is not null and new.serie_rang > 1 then
    select r.zone, r.partage_adresse into new.zone, new.partage_adresse
      from public.reservations r where r.id = new.serie_id;
    new.zone := nullif(btrim(new.zone), '');
    new.lieu := new.zone;
    return new;
  end if;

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

/** Lecture directe d'une ligne d'adresse (celle d'une réservation seule ou d'une série). */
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
            or public.a_la_permission('bookings.read')
            or (exists (select 1 from public.prestataires p where p.id = r.prestataire_id and p.profil_id = auth.uid())
                and (a.partage_anticipe
                     or exists (select 1 from public.reservations d
                                 where (d.id = r.id or d.serie_id = r.id)
                                   and d.statut in ('confirmee', 'terminee')))))
  );
$$;
revoke all on function public.peut_lire_adresse(uuid) from public, anon;
grant execute on function public.peut_lire_adresse(uuid) to authenticated;

/** L'adresse d'une réservation (une date d'une série : celle de la série) si on peut la lire pour CETTE date. */
create or replace function public.adresse_reservation(reservation uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select a.adresse from public.reservations r
    join public.reservations_adresses a on a.reservation_id = coalesce(r.serie_id, r.id)
   where r.id = adresse_reservation.reservation
     and (r.client_id = auth.uid()
          or public.a_la_permission('bookings.read')
          or (exists (select 1 from public.prestataires p where p.id = r.prestataire_id and p.profil_id = auth.uid())
              and (a.partage_anticipe or r.statut in ('confirmee', 'terminee'))));
$$;
revoke all on function public.adresse_reservation(uuid) from public, anon;
grant execute on function public.adresse_reservation(uuid) to authenticated;
