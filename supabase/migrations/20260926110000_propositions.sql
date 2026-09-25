-- Devis et statuts enrichis.
--
-- Une demande n'appelait qu'un oui ou un non. Le prestataire peut désormais y
-- répondre par une proposition chiffrée — lignes, total, validité — que le
-- client accepte ou refuse ; une nouvelle proposition remplace la précédente.
-- La demande sait aussi si elle a été vue, et « terminée » est posée par le
-- prestataire : l'horloge ne sert plus que de filet, trois jours après.
--
-- Compatibilité : aucun statut de réservation ni type de notification
-- nouveau, que les versions installées ne sauraient pas afficher. Le devis
-- arrive dans le fil comme un message dont le texte se suffit à lui-même.

-- ---------------------------------------------------------------------------
-- Réservation : ce que le serveur seul renseigne.
-- ---------------------------------------------------------------------------
alter table public.reservations
  add column if not exists vue_le timestamptz,
  add column if not exists prix_convenu_fcfa integer check (prix_convenu_fcfa is null or prix_convenu_fcfa >= 0),
  add column if not exists terminee_le timestamptz;

comment on column public.reservations.vue_le is
  'Première lecture de la demande par le prestataire.';
comment on column public.reservations.prix_convenu_fcfa is
  'Total du devis accepté ; vide quand aucun devis n''a été conclu.';

-- Security invoker à dessein : current_user y vaut le rôle de la requête.
-- Une fonction serveur (propriétaire postgres) passe ; un client, non.
create or replace function public.reservations_champs_serveur()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if current_user in ('authenticated', 'anon') then
    new.vue_le := old.vue_le;
    new.prix_convenu_fcfa := old.prix_convenu_fcfa;
    new.terminee_le := old.terminee_le;
  end if;
  if new.statut = 'terminee' and old.statut is distinct from 'terminee' then
    new.terminee_le := coalesce(new.terminee_le, now());
  end if;
  return new;
end;
$$;

drop trigger if exists reservations_champs_serveur on public.reservations;
create trigger reservations_champs_serveur
  before update on public.reservations
  for each row execute function public.reservations_champs_serveur();

-- Le prestataire ne clôt pas une prestation qui n'a pas commencé : ce serait
-- ouvrir un avis sur un service qui n'a pas eu lieu.
create or replace function public.reservations_guard_update()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  is_client boolean := auth.uid() = old.client_id;
  is_prestataire boolean := exists (
    select 1 from public.prestataires
    where id = old.prestataire_id and profil_id = auth.uid()
  );
begin
  if auth.role() = 'service_role' or current_user not in ('authenticated', 'anon') then
    return new;
  end if;

  if new.prestataire_id is distinct from old.prestataire_id
     or new.client_id is distinct from old.client_id
     or new.date_evenement is distinct from old.date_evenement
     or new.type_creneau is distinct from old.type_creneau
     or new.heure_debut is distinct from old.heure_debut
     or new.duree_heures is distinct from old.duree_heures
     or new.date_fin is distinct from old.date_fin
     or new.lieu is distinct from old.lieu
     or new.nb_personnes is distinct from old.nb_personnes
     or new.message is distinct from old.message
     or new.acompte_statut is distinct from old.acompte_statut
     or new.reponse_attendue_avant is distinct from old.reponse_attendue_avant
     or new.signalee_sans_reponse_le is distinct from old.signalee_sans_reponse_le then
    raise exception 'Modification non autorisée sur cette réservation';
  end if;

  if is_prestataire then
    if new.statut is distinct from old.statut
       and not (
         (old.statut = 'en_attente' and new.statut in ('confirmee', 'refusee'))
         or (old.statut = 'confirmee' and new.statut = 'terminee')
       ) then
      raise exception 'Transition de statut non autorisée pour le prestataire';
    end if;
    if new.statut = 'terminee' and old.statut = 'confirmee' and old.date_evenement > current_date then
      raise exception 'La prestation n''a pas encore eu lieu'
        using errcode = 'P0001', hint = 'pas_encore_commencee';
    end if;
  elsif is_client then
    if new.statut is distinct from old.statut
       and not (old.statut = 'en_attente' and new.statut = 'annulee') then
      raise exception 'Un client ne peut qu''annuler une réservation en attente';
    end if;
  else
    raise exception 'Non autorisé';
  end if;

  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- La proposition.
-- ---------------------------------------------------------------------------
create table if not exists public.propositions (
  id uuid primary key default gen_random_uuid(),
  reservation_id uuid not null references public.reservations (id) on delete cascade,
  lignes jsonb not null,
  total_fcfa integer not null check (total_fcfa between 1 and 100000000),
  message text check (message is null or char_length(message) <= 1000),
  valable_jusqu_au timestamptz not null,
  statut text not null default 'envoyee'
    check (statut in ('envoyee', 'acceptee', 'refusee', 'remplacee')),
  repondue_le timestamptz,
  created_at timestamptz not null default now(),
  constraint propositions_lignes_forme check (
    jsonb_typeof(lignes) = 'array' and jsonb_array_length(lignes) between 1 and 20
  )
);

comment on table public.propositions is
  'Devis d''un prestataire en réponse à une demande. Expiré quand envoyé et hors validité.';

create index if not exists propositions_reservation_idx
  on public.propositions (reservation_id, created_at desc);

-- Une seule proposition en attente de réponse par demande.
create unique index if not exists propositions_une_envoyee
  on public.propositions (reservation_id) where statut = 'envoyee';

alter table public.propositions enable row level security;

create policy "propositions_select_participants"
  on public.propositions for select
  to authenticated
  using (public.est_participant(reservation_id));

-- Aucune écriture directe : tout passe par les fonctions ci-dessous.
grant select on public.propositions to authenticated;

-- Le devis s'inscrit dans le fil.
alter table public.messages
  add column if not exists proposition_id uuid references public.propositions (id) on delete cascade;

alter table public.messages drop constraint if exists messages_type_check;
alter table public.messages add constraint messages_type_check
  check (type in ('texte', 'demande', 'media', 'proposition'));

create or replace function public.messages_guard_update()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  if new.reservation_id is distinct from old.reservation_id
     or new.conversation_id is distinct from old.conversation_id
     or new.proposition_id is distinct from old.proposition_id
     or new.auteur_id is distinct from old.auteur_id
     or new.contenu is distinct from old.contenu
     or new.type is distinct from old.type
     or new.media_chemin is distinct from old.media_chemin
     or new.media_type is distinct from old.media_type
     or new.created_at is distinct from old.created_at then
    raise exception 'Un message envoyé ne peut plus être modifié';
  end if;
  if old.auteur_id = auth.uid() then
    raise exception 'On ne marque pas comme lu son propre message';
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- « 400 000 FCFA » : le séparateur de milliers ne dépend pas de la langue du
-- serveur.
-- ---------------------------------------------------------------------------
create or replace function public.fcfa_texte(montant bigint)
returns text
language sql
immutable
set search_path = public
as $$
  select replace(to_char(montant, 'FM999G999G999G999'), ',', ' ') || ' FCFA';
$$;

-- ---------------------------------------------------------------------------
-- Envoyer un devis.
-- ---------------------------------------------------------------------------
create or replace function public.proposer_devis(
  reservation uuid,
  lignes jsonb,
  message text default null,
  validite_jours integer default 7
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.reservations;
  entreprise text;
  ligne jsonb;
  propres jsonb := '[]'::jsonb;
  libelle text;
  montant bigint;
  total bigint := 0;
  nouvelle uuid;
  jusqu_au timestamptz;
  texte text;
begin
  select * into r from public.reservations where id = reservation for update;
  select nom_entreprise into entreprise from public.prestataires
   where id = r.prestataire_id and profil_id = auth.uid();
  if r.id is null or entreprise is null then
    raise exception 'Non autorisé' using errcode = 'P0001', hint = 'non_autorise';
  end if;
  if r.statut <> 'en_attente' then
    raise exception 'Cette demande n''attend plus de réponse' using errcode = 'P0001', hint = 'demande_close';
  end if;

  if jsonb_typeof(lignes) <> 'array' or jsonb_array_length(lignes) not between 1 and 20 then
    raise exception 'Un devis compte de 1 à 20 lignes' using errcode = 'P0001', hint = 'lignes_invalides';
  end if;
  for ligne in select * from jsonb_array_elements(lignes) loop
    libelle := left(btrim(coalesce(ligne ->> 'libelle', '')), 120);
    begin
      montant := (ligne ->> 'montant_fcfa')::bigint;
    exception when others then
      montant := null;
    end;
    if libelle = '' or montant is null or montant < 0 or montant > 50000000 then
      raise exception 'Chaque ligne a un libellé et un montant' using errcode = 'P0001', hint = 'lignes_invalides';
    end if;
    propres := propres || jsonb_build_array(jsonb_build_object('libelle', libelle, 'montant_fcfa', montant));
    total := total + montant;
  end loop;
  if total < 1 or total > 100000000 then
    raise exception 'Montant total invalide' using errcode = 'P0001', hint = 'total_invalide';
  end if;

  jusqu_au := now() + make_interval(days => least(greatest(coalesce(validite_jours, 7), 1), 30));
  message := nullif(left(btrim(coalesce(message, '')), 1000), '');

  update public.propositions set statut = 'remplacee'
   where reservation_id = r.id and statut = 'envoyee';

  insert into public.propositions (reservation_id, lignes, total_fcfa, message, valable_jusqu_au)
  values (r.id, propres, total, message, jusqu_au)
  returning id into nouvelle;

  -- Le texte seul suffit aux versions installées, qui n'affichent pas la carte.
  texte := 'Devis : ' || public.fcfa_texte(total);
  for ligne in select * from jsonb_array_elements(propres) loop
    texte := texte || E'\n· ' || (ligne ->> 'libelle') || ' : '
      || public.fcfa_texte((ligne ->> 'montant_fcfa')::bigint);
  end loop;
  texte := texte || E'\nValable jusqu''au ' || to_char(jusqu_au at time zone 'Africa/Dakar', 'DD/MM/YYYY')
    || coalesce(E'\n\n' || message, '');

  insert into public.messages (reservation_id, auteur_id, contenu, type, proposition_id)
  values (r.id, auth.uid(), left(texte, 2000), 'proposition', nouvelle);

  return nouvelle;
end;
$$;

revoke all on function public.proposer_devis(uuid, jsonb, text, integer) from public, anon;
grant execute on function public.proposer_devis(uuid, jsonb, text, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Répondre à un devis. L'accepter confirme la réservation, au prix convenu.
-- ---------------------------------------------------------------------------
create or replace function public.repondre_devis(proposition uuid, accepter boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  p public.propositions;
  r public.reservations;
begin
  select * into p from public.propositions where id = proposition for update;
  select * into r from public.reservations where id = p.reservation_id for update;
  if p.id is null or r.client_id is distinct from auth.uid() then
    raise exception 'Non autorisé' using errcode = 'P0001', hint = 'non_autorise';
  end if;
  if p.statut <> 'envoyee' then
    raise exception 'Ce devis a déjà reçu une réponse' using errcode = 'P0001', hint = 'devis_clos';
  end if;
  if r.statut <> 'en_attente' then
    raise exception 'Cette demande est close' using errcode = 'P0001', hint = 'demande_close';
  end if;

  if not accepter then
    update public.propositions set statut = 'refusee', repondue_le = now() where id = p.id;
    insert into public.messages (reservation_id, auteur_id, contenu)
    values (r.id, auth.uid(), 'Devis de ' || public.fcfa_texte(p.total_fcfa) || ' refusé.');
    return;
  end if;

  if p.valable_jusqu_au < now() then
    raise exception 'Ce devis a expiré' using errcode = 'P0001', hint = 'devis_expire';
  end if;

  update public.propositions set statut = 'acceptee', repondue_le = now() where id = p.id;
  -- La vérification du créneau s'applique comme pour une confirmation.
  update public.reservations
     set statut = 'confirmee', prix_convenu_fcfa = p.total_fcfa
   where id = r.id;
  insert into public.messages (reservation_id, auteur_id, contenu)
  values (r.id, auth.uid(), 'Devis de ' || public.fcfa_texte(p.total_fcfa) || ' accepté.');
end;
$$;

revoke all on function public.repondre_devis(uuid, boolean) from public, anon;
grant execute on function public.repondre_devis(uuid, boolean) to authenticated;

-- Un devis est une réponse : la demande n'est plus « sans réponse ».
create or replace function public.signaler_demandes_sans_reponse()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  demande record;
  nb integer := 0;
begin
  for demande in
    select r.id, r.client_id, r.date_evenement, p.nom_entreprise
    from public.reservations r
    join public.prestataires p on p.id = r.prestataire_id
    where r.statut = 'en_attente'
      and r.signalee_sans_reponse_le is null
      and r.reponse_attendue_avant < now()
      and not exists (select 1 from public.propositions pr where pr.reservation_id = r.id)
    for update of r skip locked
  loop
    insert into public.notifications (destinataire_id, type, titre, corps, reservation_id)
    values (demande.client_id, 'demande_sans_reponse', 'Pas encore de réponse',
            demande.nom_entreprise || ' n''a pas répondu dans les 48 h. '
            || 'L''équipe Presta Konnect est prévenue et revient vers vous.', demande.id);

    insert into public.notifications (destinataire_id, type, titre, corps, reservation_id)
    select a.id, 'demande_sans_reponse', 'Demande sans réponse',
           demande.nom_entreprise || ' n''a pas répondu à une demande pour le '
           || to_char(demande.date_evenement, 'DD/MM/YYYY') || ' (délai de 48 h dépassé).',
           demande.id
    from public.profils a
    where a.role = 'admin';

    update public.reservations set signalee_sans_reponse_le = now() where id = demande.id;
    nb := nb + 1;
  end loop;
  return nb;
end;
$$;

-- ---------------------------------------------------------------------------
-- « Vue » : la carte de demande lue par le prestataire.
-- ---------------------------------------------------------------------------
create or replace function public.reservations_marquer_vue()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.reservations set vue_le = new.lu_le
   where id = new.reservation_id and vue_le is null;
  return new;
end;
$$;

revoke all on function public.reservations_marquer_vue() from public, anon, authenticated;

drop trigger if exists messages_demande_vue on public.messages;
create trigger messages_demande_vue
  after update of lu_le on public.messages
  for each row
  when (new.type = 'demande' and old.lu_le is null and new.lu_le is not null)
  execute function public.reservations_marquer_vue();

alter table public.reservations disable trigger reservations_set_updated_at;
update public.reservations r
   set vue_le = m.lu_le
  from public.messages m
 where m.reservation_id = r.id and m.type = 'demande' and m.lu_le is not null and r.vue_le is null;
alter table public.reservations enable trigger reservations_set_updated_at;

-- ---------------------------------------------------------------------------
-- « Terminée » : le prestataire la pose ; l'avis est demandé à ce moment-là.
-- ---------------------------------------------------------------------------
create or replace function public.notifier_cloture()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  entreprise text;
begin
  select nom_entreprise into entreprise from public.prestataires where id = new.prestataire_id;
  insert into public.notifications (destinataire_id, type, titre, corps, reservation_id)
  values (new.client_id, 'prestation_terminee', 'Comment s''est passée la prestation ?',
          'Votre avis sur ' || entreprise || ' aide les prochains clients à choisir.', new.id);
  return new;
end;
$$;

revoke all on function public.notifier_cloture() from public, anon, authenticated;

drop trigger if exists reservations_notifier_cloture on public.reservations;
create trigger reservations_notifier_cloture
  after update of statut on public.reservations
  for each row
  when (new.statut = 'terminee' and old.statut is distinct from 'terminee')
  execute function public.notifier_cloture();

-- Le filet : sans signe du prestataire trois jours après la fin, la
-- prestation est close et le client interrogé (par le déclencheur ci-dessus).
create or replace function public.cloturer_prestations()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  nb integer;
begin
  with closes as (
    update public.reservations r
       set statut = 'terminee'
     where r.statut = 'confirmee'
       and public.fin_creneau(r) < now() - interval '3 days'
    returning r.id
  )
  select count(*) into nb from closes;
  return nb;
end;
$$;
