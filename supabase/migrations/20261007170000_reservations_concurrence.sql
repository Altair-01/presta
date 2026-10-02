-- Réservations : plus de double réservation ni de contournement des limites
-- par des requêtes simultanées, et pas de réservation de sa propre fiche
-- (audit du 01/10/2026, phase 8).
--
-- ANO-016 — Le contrôle du créneau lisait les réservations confirmées, puis
-- confirmait : cinq confirmations simultanées sur une journée de capacité 1
-- en ont confirmé quatre. ANO-017 — même course pour la limite de demandes en
-- attente (six créées sur dix, pour une limite de trois). Un verrou de
-- transaction par prestataire, pris avant ces contrôles, fait passer les
-- opérations concurrentes l'une après l'autre : la seconde voit la première.
-- Un prestataire reçoit peu de demandes à la même seconde ; l'attente est
-- négligeable. (pg_advisory_xact_lock est appelé directement : le contrôle du
-- créneau s'exécute avec les droits de la personne.)
--
-- ANO-018 — un prestataire pouvait réserver sa propre fiche, puis, la
-- prestation « terminée », se laisser un avis.

do $$
declare
  def text;
begin
  -- Contrôle du créneau : verrou avant toute lecture des réservations.
  def := pg_get_functiondef('public.reservations_verifier_creneau()'::regprocedure);
  def := replace(def, $a$begin
  if new.hors_calendrier then$a$, $b$begin
  if tg_op = 'INSERT' or (new.statut = 'confirmee' and old.statut is distinct from 'confirmee') then
    perform pg_advisory_xact_lock(hashtextextended('presta-reservations:' || new.prestataire_id::text, 0));
  end if;
  if new.hors_calendrier then$b$);
  if def not like '%pg_advisory_xact_lock%' then
    raise exception 'reservations_verifier_creneau : remplacement non appliqué';
  end if;
  execute def;

  -- Limite de demandes en attente : même verrou avant de compter.
  def := pg_get_functiondef('public.reservations_limiter_demandes()'::regprocedure);
  def := replace(def, $a$  select count(*) into en_cours$a$, $b$  perform pg_advisory_xact_lock(hashtextextended('presta-reservations:' || new.prestataire_id::text, 0));
  select count(*) into en_cours$b$);
  if def not like '%pg_advisory_xact_lock%' then
    raise exception 'reservations_limiter_demandes : remplacement non appliqué';
  end if;
  execute def;

  -- Pas d'avis sur sa propre fiche, même pour une réservation déjà en base.
  def := pg_get_functiondef('public.avis_guard()'::regprocedure);
  def := replace(def, $a$  select * into reservation from public.reservations where id = new.reservation_id;$a$, $b$  select * into reservation from public.reservations where id = new.reservation_id;
  if exists (select 1 from public.prestataires p where p.id = new.prestataire_id and p.profil_id = new.client_id) then
    raise exception 'Pas d''avis sur sa propre fiche' using errcode = 'P0001', hint = 'propre_fiche';
  end if;$b$);
  if def not like '%propre_fiche%' then
    raise exception 'avis_guard : remplacement non appliqué';
  end if;
  execute def;
end;
$$;

create or replace function public.reservations_pas_sa_fiche()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from public.prestataires p where p.id = new.prestataire_id and p.profil_id = new.client_id) then
    raise exception 'Vous ne pouvez pas réserver votre propre fiche' using errcode = 'P0001', hint = 'propre_fiche';
  end if;
  return new;
end;
$$;
revoke all on function public.reservations_pas_sa_fiche() from public, anon, authenticated;

drop trigger if exists reservations_pas_sa_fiche on public.reservations;
create trigger reservations_pas_sa_fiche
  before insert on public.reservations
  for each row execute function public.reservations_pas_sa_fiche();
