-- PK-14 (revue du 28/10/2026) : lignes d'adresse écrites à tort pour les dates suivantes d'une série.
-- SCRIPT SÉPARÉ, PAS UNE MIGRATION : il touche des données. À lancer à la main, après validation, dans
-- l'éditeur SQL (ou psql), APRÈS la migration 20261028150600 (qui empêche d'en créer de nouvelles).
--
-- Contexte : jusqu'à 20261028150600, chaque date suivante d'une série (rang > 1) recevait sa propre
-- ligne dans `reservations_adresses`, contenant le `lieu` recopié de la première date — c'est-à-dire
-- la ZONE (« Mermoz »), pas une adresse. Ces lignes ne sont jamais lues : `adresse_reservation` et le
-- déclencheur de confirmation lisent la ligne de la première date (`serie_id`).
--
-- Critères (tous requis) : la ligne appartient à une date de rang > 1 d'une série ; son texte est
-- exactement la zone de la première date (seul texte que l'ancien déclencheur pouvait y mettre : une
-- date suivante n'avait d'adresse que si la série avait une zone). Une ligne de rang > 1 dont le texte
-- diffère n'est PAS touchée : elle est listée pour examen.
-- Deux adresses identiques sur des réservations différentes ne sont jamais traitées comme doublons.
--
-- Déroulé : 1) aperçu  2) sauvegarde dans `pk14_sauvegarde` (table de travail, gardée)  3) suppression
-- 4) contrôles. Retour arrière : `insert into public.reservations_adresses select reservation_id,
-- adresse, partage_anticipe, cree_le from public.pk14_sauvegarde on conflict do nothing;`
-- En production au 28/10/2026 : la table n'existe pas encore (D4 non poussé) — rien à faire.

begin;

-- 1. Aperçu.
create temporary table pk14_cibles as
select a.reservation_id, a.adresse, a.partage_anticipe, a.cree_le, r.serie_id, r.serie_rang,
       t.zone as zone_tete,
       coalesce(a.adresse = nullif(btrim(t.zone), ''), false) as copie_de_la_zone
  from public.reservations_adresses a
  join public.reservations r on r.id = a.reservation_id
  join public.reservations t on t.id = r.serie_id
 where r.serie_rang > 1;

select 'à supprimer' as action, count(*) from pk14_cibles where copie_de_la_zone
union all
select 'à examiner (texte différent, non touché)', count(*) from pk14_cibles where not copie_de_la_zone;
select reservation_id, serie_rang, adresse from pk14_cibles where not copie_de_la_zone;

-- 2. Sauvegarde (table permanente de travail, à supprimer une fois la correction validée).
create table if not exists public.pk14_sauvegarde (
  reservation_id uuid primary key, adresse text, partage_anticipe boolean, cree_le timestamptz,
  supprime_le timestamptz not null default now()
);
alter table public.pk14_sauvegarde enable row level security;
revoke all on public.pk14_sauvegarde from public, anon, authenticated;
insert into public.pk14_sauvegarde (reservation_id, adresse, partage_anticipe, cree_le)
select reservation_id, adresse, partage_anticipe, cree_le from pk14_cibles where copie_de_la_zone
on conflict (reservation_id) do nothing;

-- 3. Suppression, journalisée.
delete from public.reservations_adresses a using pk14_cibles c
 where a.reservation_id = c.reservation_id and c.copie_de_la_zone;
do $$
begin
  raise notice 'PK-14 : % ligne(s) supprimée(s), sauvegardées dans public.pk14_sauvegarde.',
    (select count(*) from pk14_cibles where copie_de_la_zone);
end;
$$;

-- 4. Contrôles : plus aucune copie de zone ; chaque date confirmée d'une série lit toujours l'adresse
--    de sa série (même nombre avant / après, la ligne de la première date n'est pas touchée).
select 'restantes (copies de zone)' as controle, count(*) from public.reservations_adresses a
  join public.reservations r on r.id = a.reservation_id join public.reservations t on t.id = r.serie_id
 where r.serie_rang > 1 and a.adresse = nullif(btrim(t.zone), '');
select 'premières dates avec adresse' as controle, count(*) from public.reservations_adresses a
  join public.reservations r on r.id = a.reservation_id where r.serie_rang = 1;

-- Relire les résultats, puis COMMIT (ou ROLLBACK).
