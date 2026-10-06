-- Clôture bilatérale d'une réservation (lot A de docs/cloture/analyse.md).
--
-- Le prestataire déclare la prestation terminée ; le client la confirme, ou
-- signale un problème (litige). Sans réponse au bout du délai réglé
-- (cloture.delai_validation_heures, 72 h par défaut), elle est confirmée
-- tacitement. Une fois confirmée et sans litige actif, la réservation est
-- clôturée : le serveur rassemble le dossier, en calcule l'empreinte SHA-256
-- et l'inscrit dans l'historique.
--
-- Deux états, posés par le serveur seul :
--   etat_prestation : a_venir → declaree_terminee → validee
--                                               ↘ contestee (litige du client)
--                     annulee (demande refusée ou annulée)
--   etat_cloture    : ouverte → en_attente → cloturee | cloturee_avec_litige
--                                         | cloturee_par_equipe
--                     contestee (litige actif), annulee
-- `statut` ne change pas de sens pour les applis déjà distribuées : il passe
-- à 'terminee' à la confirmation (c'est elle qui ouvre l'avis).
--
-- Historique : evenements_reservation, en insertion seule, chaque événement
-- portant l'empreinte du précédent (verifier_chaine_reservation). Aucune
-- lecture directe : les parties passent par historique_reservation() (sans
-- adresse IP ni navigateur), l'équipe par admin_reservation_cloture().
--
-- Compatibilité : une build qui « marque terminée » (mise à jour du statut par
-- le prestataire) déclare désormais la prestation, sans erreur ; le client
-- d'une ancienne build, sans bouton de confirmation, est couvert par
-- l'acceptation tacite.

-- ─── États ───────────────────────────────────────────────────────────────────

alter table public.reservations
  add column if not exists etat_prestation text not null default 'a_venir'
    check (etat_prestation in ('a_venir', 'declaree_terminee', 'contestee', 'validee', 'annulee')),
  add column if not exists etat_cloture text not null default 'ouverte'
    check (etat_cloture in ('ouverte', 'en_attente', 'contestee', 'cloturee', 'cloturee_avec_litige',
                            'cloturee_par_equipe', 'annulee')),
  add column if not exists declaree_terminee_le timestamptz,
  add column if not exists declaree_par text check (declaree_par is null or declaree_par in ('prestataire', 'systeme')),
  add column if not exists validation_echeance timestamptz,
  add column if not exists validation_rappel_le timestamptz,
  add column if not exists validee_le timestamptz,
  add column if not exists validation_methode text
    check (validation_methode is null or validation_methode in ('explicite', 'tacite', 'equipe', 'reprise')),
  add column if not exists cloturee_le timestamptz;

comment on column public.reservations.etat_prestation is
  'Posé par le serveur : déclaration du prestataire, confirmation du client, contestation (lot A de la clôture).';
comment on column public.reservations.etat_cloture is
  'Posé par le serveur : clôture déterminée par peut_cloturer() (docs/cloture/analyse.md).';

-- Reprise de l'existant, sans déclencher les notifications ni les e-mails.
alter table public.reservations disable trigger user;
update public.reservations set
  etat_prestation = case statut when 'terminee' then 'validee' when 'annulee' then 'annulee'
                                when 'refusee' then 'annulee' else 'a_venir' end,
  etat_cloture = case statut when 'terminee' then 'cloturee' when 'annulee' then 'annulee'
                             when 'refusee' then 'annulee' else 'ouverte' end,
  validee_le = case when statut = 'terminee' then coalesce(terminee_le, updated_at) end,
  validation_methode = case when statut = 'terminee' then 'reprise' end,
  cloturee_le = case when statut = 'terminee' then coalesce(terminee_le, updated_at) end;
alter table public.reservations enable trigger user;

create index if not exists reservations_validation_echeance_idx
  on public.reservations (validation_echeance) where etat_prestation = 'declaree_terminee';
create index if not exists reservations_a_declarer_idx
  on public.reservations (date_evenement) where statut = 'confirmee' and etat_prestation = 'a_venir';

insert into public.parametres (cle, valeur, libelle, section, minimum, maximum)
values ('cloture.delai_validation_heures', '72',
        'Délai laissé au client pour confirmer une prestation déclarée terminée (heures)', 'reservation', 24, 336)
on conflict (cle) do nothing;

-- ─── Historique chaîné ───────────────────────────────────────────────────────

create table if not exists public.evenements_reservation (
  id bigint generated always as identity primary key,
  reservation_id uuid not null references public.reservations (id) on delete cascade,
  rang integer not null check (rang >= 1),
  cree_le timestamptz not null default clock_timestamp(),
  type text not null check (type in ('reprise', 'creee', 'confirmee', 'refusee', 'annulee', 'devis_accepte',
                                     'prestation_declaree', 'prestation_validee', 'prestation_contestee',
                                     'litige_ouvert', 'litige_clos', 'cloturee')),
  acteur_id uuid,
  acteur_role text not null check (acteur_role in ('client', 'prestataire', 'equipe', 'systeme')),
  methode text check (methode is null or char_length(methode) <= 80),
  session_id text check (session_id is null or char_length(session_id) <= 64),
  ip text check (ip is null or char_length(ip) <= 64),
  agent text check (agent is null or char_length(agent) <= 300),
  donnees jsonb not null default '{}'::jsonb check (octet_length(donnees::text) <= 8000),
  hash_precedent text check (hash_precedent is null or hash_precedent ~ '^[0-9a-f]{64}$'),
  hash text not null check (hash ~ '^[0-9a-f]{64}$'),
  unique (reservation_id, rang)
);
comment on table public.evenements_reservation is
  'Historique d''une réservation, en insertion seule ; chaque événement porte l''empreinte du précédent.';

alter table public.evenements_reservation enable row level security;
-- Aucune politique : ni lecture ni écriture par l'API (fonctions ci-dessous).
revoke all on public.evenements_reservation from anon, authenticated;
grant select on public.evenements_reservation to service_role;

create or replace function public.historique_immuable()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  -- Seule la suppression de la réservation elle-même (clé de service, nettoyage
  -- des comptes de test) emporte son historique ou son dossier.
  if tg_op = 'DELETE' and pg_trigger_depth() > 1 then
    return old;
  end if;
  raise exception 'L''historique d''une réservation ne se modifie pas'
    using errcode = '42501', hint = 'historique_immuable';
end;
$$;

drop trigger if exists evenements_reservation_immuables on public.evenements_reservation;
create trigger evenements_reservation_immuables
  before update or delete on public.evenements_reservation
  for each row execute function public.historique_immuable();
drop trigger if exists evenements_reservation_non_vidable on public.evenements_reservation;
create trigger evenements_reservation_non_vidable
  before truncate on public.evenements_reservation
  for each statement execute function public.historique_immuable();

/** Empreinte d'un événement : tous ses champs, et celle du précédent. */
create or replace function public.empreinte_evenement(e public.evenements_reservation)
returns text
language sql
stable
set search_path = public
as $$
  select encode(sha256(convert_to(jsonb_build_array(
    e.hash_precedent, e.reservation_id, e.rang,
    to_char(e.cree_le at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
    e.type, e.acteur_id, e.acteur_role, e.methode, e.session_id, e.ip, e.agent, e.donnees
  )::text, 'UTF8')), 'hex');
$$;

/** Rôle d'une personne dans une réservation ; personne (tâche planifiée, clé de service) : le serveur. */
create or replace function public.role_dans_reservation(r public.reservations, qui uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select case
    when qui is null then 'systeme'
    when qui = r.client_id then 'client'
    when exists (select 1 from public.prestataires p where p.id = r.prestataire_id and p.profil_id = qui) then 'prestataire'
    when exists (select 1 from public.admin_membres m where m.profil_id = qui) then 'equipe'
    else 'systeme'
  end;
$$;

/**
 * Inscrit un événement au bout de la chaîne de la réservation. La ligne de la
 * réservation est verrouillée : deux événements simultanés ne se disputent pas
 * le même rang. Auteur, session, adresse IP et navigateur viennent de la
 * requête, jamais du client.
 */
create or replace function public.consigner_evenement(
  reservation uuid, type text, donnees jsonb default '{}'::jsonb, methode text default null
)
returns public.evenements_reservation
language plpgsql
security definer
set search_path = public
as $$
declare
  entetes jsonb := coalesce(nullif(current_setting('request.headers', true), '')::jsonb, '{}'::jsonb);
  jeton jsonb := coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb);
  r public.reservations;
  precedent public.evenements_reservation;
  e public.evenements_reservation;
begin
  select * into r from public.reservations where id = consigner_evenement.reservation for update;
  if r.id is null then
    raise exception 'Réservation introuvable' using errcode = 'P0002', hint = 'introuvable';
  end if;
  select * into precedent from public.evenements_reservation
   where reservation_id = r.id order by rang desc limit 1;

  e.reservation_id := r.id;
  e.rang := coalesce(precedent.rang, 0) + 1;
  e.cree_le := clock_timestamp();
  e.type := consigner_evenement.type;
  e.acteur_id := auth.uid();
  e.acteur_role := public.role_dans_reservation(r, e.acteur_id);
  e.methode := left(consigner_evenement.methode, 80);
  e.session_id := left(jeton ->> 'session_id', 64);
  e.ip := left(coalesce(entetes ->> 'cf-connecting-ip', entetes ->> 'x-real-ip',
                        nullif(split_part(entetes ->> 'x-forwarded-for', ',', 1), '')), 64);
  e.agent := left(entetes ->> 'user-agent', 300);
  e.donnees := coalesce(consigner_evenement.donnees, '{}'::jsonb);
  e.hash_precedent := precedent.hash;
  e.hash := public.empreinte_evenement(e);

  insert into public.evenements_reservation
    (reservation_id, rang, cree_le, type, acteur_id, acteur_role, methode, session_id, ip, agent,
     donnees, hash_precedent, hash)
  values (e.reservation_id, e.rang, e.cree_le, e.type, e.acteur_id, e.acteur_role, e.methode, e.session_id,
          e.ip, e.agent, e.donnees, e.hash_precedent, e.hash)
  returning * into e;
  return e;
end;
$$;

/** Recalcule la chaîne : la première rupture (rang, empreinte, lien) est signalée. */
create or replace function public.verifier_chaine_reservation(reservation uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  e public.evenements_reservation;
  attendu text;
  n integer := 0;
begin
  for e in select * from public.evenements_reservation
            where reservation_id = verifier_chaine_reservation.reservation order by rang loop
    n := n + 1;
    if e.rang <> n or e.hash_precedent is distinct from attendu or e.hash <> public.empreinte_evenement(e) then
      return jsonb_build_object('intacte', false, 'evenements', n, 'rupture_rang', e.rang);
    end if;
    attendu := e.hash;
  end loop;
  return jsonb_build_object('intacte', true, 'evenements', n, 'derniere_empreinte', attendu);
end;
$$;

-- Le début de chaque chaîne : l'état de chaque réservation existante.
do $$
declare
  r public.reservations;
begin
  for r in select * from public.reservations order by created_at loop
    perform public.consigner_evenement(r.id, 'reprise', jsonb_build_object(
      'statut', r.statut, 'etat_prestation', r.etat_prestation, 'etat_cloture', r.etat_cloture,
      'creee_le', r.created_at));
  end loop;
end;
$$;

-- ─── Dossier de clôture ──────────────────────────────────────────────────────

create table if not exists public.clotures (
  reservation_id uuid primary key references public.reservations (id) on delete cascade,
  identifiant text not null unique check (identifiant ~ '^CL-[0-9]{8}-[0-9A-F]{12}$'),
  cloturee_le timestamptz not null default clock_timestamp(),
  mode text not null check (mode in ('validation', 'tacite', 'equipe')),
  issue text not null check (issue in ('realisee', 'non_realisee')),
  montant_final_fcfa integer check (montant_final_fcfa is null or montant_final_fcfa >= 0),
  paquet jsonb not null check (octet_length(paquet::text) <= 200000),
  hash_paquet text not null check (hash_paquet ~ '^[0-9a-f]{64}$'),
  hash_evenement text not null check (hash_evenement ~ '^[0-9a-f]{64}$')
);
comment on table public.clotures is
  'Dossier figé à la clôture d''une réservation et son empreinte SHA-256 ; écrit une fois, jamais modifié.';

alter table public.clotures enable row level security;
revoke all on public.clotures from anon, authenticated;
grant select on public.clotures to service_role;

drop trigger if exists clotures_immuables on public.clotures;
create trigger clotures_immuables
  before update or delete on public.clotures
  for each row execute function public.historique_immuable();
drop trigger if exists clotures_non_vidable on public.clotures;
create trigger clotures_non_vidable
  before truncate on public.clotures
  for each statement execute function public.historique_immuable();

create or replace function public.empreinte_paquet(paquet jsonb)
returns text
language sql
stable
set search_path = public
as $$
  select encode(sha256(convert_to(paquet::text, 'UTF8')), 'hex');
$$;

/** Un litige en cours bloque la clôture. */
create or replace function public.litige_actif(reservation uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.litiges l
                  where l.reservation_id = litige_actif.reservation
                    and l.statut in ('ouvert', 'en_examen', 'attente_infos'));
$$;

/**
 * Ce qui manque pour clôturer, en clair. Le lot B (paiement) y ajoutera ses
 * propres raisons (solde, remboursement, paiement en attente).
 */
create or replace function public.raisons_de_ne_pas_cloturer(r public.reservations)
returns text[]
language sql
stable
security definer
set search_path = public
as $$
  select array_remove(array[
    case when r.etat_cloture in ('cloturee', 'cloturee_avec_litige', 'cloturee_par_equipe') then 'DEJA_CLOTUREE' end,
    case when r.etat_prestation = 'annulee' then 'RESERVATION_ANNULEE' end,
    case when r.statut = 'en_attente' then 'RESERVATION_NON_CONFIRMEE' end,
    case when r.etat_prestation = 'a_venir' and r.statut <> 'en_attente' then 'PRESTATION_NON_DECLAREE' end,
    case when r.etat_prestation = 'declaree_terminee' then 'VALIDATION_CLIENT_REQUISE' end,
    case when r.etat_prestation = 'contestee' then 'CONTESTATION_EN_COURS' end,
    case when public.litige_actif(r.id) then 'LITIGE_ACTIF' end
  ], null);
$$;

/** Une partie de la réservation, ou l'équipe (bookings.read). */
create or replace function public.voit_la_reservation(r public.reservations)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null and (
    auth.uid() = r.client_id
    or exists (select 1 from public.prestataires p where p.id = r.prestataire_id and p.profil_id = auth.uid())
    or public.a_la_permission('bookings.read')
  );
$$;

/** canCloseBooking : {peut_cloturer, raisons}. */
create or replace function public.peut_cloturer(reservation uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  r public.reservations;
  raisons text[];
begin
  select * into r from public.reservations where id = peut_cloturer.reservation;
  if r.id is null or not public.voit_la_reservation(r) then
    raise exception 'Réservation introuvable' using errcode = 'P0002', hint = 'introuvable';
  end if;
  raisons := public.raisons_de_ne_pas_cloturer(r);
  return jsonb_build_object('peut_cloturer', cardinality(raisons) = 0, 'raisons', to_jsonb(raisons));
end;
$$;

/**
 * Rassemble le dossier, en calcule l'empreinte, l'inscrit dans l'historique,
 * puis fige la clôture. Interne : appelée par cloturer_si_possible() et par
 * l'équipe (admin_cloturer_reservation).
 *
 * De la conversation, le dossier ne garde que le nombre de messages et leur
 * empreinte, jamais leur contenu : l'équipe ne lit pas les conversations.
 */
create or replace function public.cloturer(reservation uuid, mode text, issue text)
returns public.clotures
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.reservations;
  ident text;
  devis jsonb;
  messages_info jsonb;
  pieces jsonb;
  litiges_info jsonb;
  historique jsonb;
  paquet jsonb;
  empreinte text;
  e public.evenements_reservation;
  c public.clotures;
begin
  select * into r from public.reservations where id = cloturer.reservation for update;
  if exists (select 1 from public.clotures where reservation_id = r.id) then
    select * into c from public.clotures where reservation_id = r.id;
    return c;
  end if;
  ident := 'CL-' || to_char(clock_timestamp() at time zone 'UTC', 'YYYYMMDD') || '-'
           || upper(substr(encode(sha256(convert_to(r.id::text, 'UTF8')), 'hex'), 1, 12));

  select jsonb_build_object('id', p.id, 'total_fcfa', p.total_fcfa, 'lignes', p.lignes, 'repondue_le', p.repondue_le)
    into devis
    from public.propositions p
   where p.reservation_id = r.id and p.statut = 'acceptee'
   order by p.repondue_le desc nulls last limit 1;

  select jsonb_build_object(
           'nombre', count(*),
           'empreinte', encode(sha256(convert_to(coalesce(string_agg(
             jsonb_build_array(m.id, m.auteur_id, to_char(m.created_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"'),
                               m.type, m.contenu, m.media_chemin)::text,
             E'\n' order by m.created_at, m.id), ''), 'UTF8')), 'hex'))
    into messages_info
    from public.messages m
   where m.conversation_id = r.conversation_id and m.created_at <= clock_timestamp();

  select coalesce(jsonb_agg(jsonb_build_object(
           'chemin', o.name, 'taille', (o.metadata ->> 'size')::bigint,
           'type', o.metadata ->> 'mimetype', 'etag', o.metadata ->> 'eTag', 'depose_le', o.created_at)
           order by o.created_at), '[]'::jsonb)
    into pieces
    from public.messages m
    join storage.objects o on o.bucket_id = 'messages' and o.name = m.media_chemin
   where m.conversation_id = r.conversation_id and m.media_chemin is not null;

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', l.id, 'motif', l.motif, 'statut', l.statut, 'ouvert_le', l.created_at,
           'ouvert_par', case when l.ouvert_par = r.client_id then 'client' else 'prestataire' end,
           'decision', l.decision, 'remboursement_propose_fcfa', l.remboursement_propose_fcfa)
           order by l.created_at), '[]'::jsonb)
    into litiges_info
    from public.litiges l where l.reservation_id = r.id;

  select coalesce(jsonb_agg(jsonb_build_object('rang', ev.rang, 'type', ev.type, 'le', ev.cree_le,
                                               'role', ev.acteur_role, 'hash', ev.hash) order by ev.rang), '[]'::jsonb)
    into historique
    from public.evenements_reservation ev where ev.reservation_id = r.id;

  paquet := jsonb_build_object(
    'version', 1,
    'identifiant', ident,
    'mode', cloturer.mode,
    'issue', cloturer.issue,
    'reservation', jsonb_build_object(
      'id', r.id, 'creee_le', r.created_at, 'statut', r.statut,
      'prestation', r.prestation_titre, 'mecanique', r.prestation_mecanique,
      'creneau', jsonb_build_object('type', r.type_creneau, 'date', r.date_evenement, 'heure_debut', r.heure_debut,
                                    'duree_heures', r.duree_heures, 'date_fin', r.date_fin, 'urgence', r.urgence),
      'lieu', r.lieu, 'nb_personnes', r.nb_personnes, 'quantite', r.quantite,
      'options', r.options_choisies, 'serie', jsonb_build_object('id', r.serie_id, 'rang', r.serie_rang)),
    'parties', jsonb_build_object('client', r.client_id, 'prestataire', r.prestataire_id),
    'prix', jsonb_build_object('estimation_fcfa', r.estimation_fcfa, 'estimation_max_fcfa', r.estimation_max_fcfa,
                               'convenu_fcfa', r.prix_convenu_fcfa, 'devis_accepte', devis),
    'prestation', jsonb_build_object('declaree_le', r.declaree_terminee_le, 'declaree_par', r.declaree_par,
                                     'validee_le', r.validee_le, 'validation', r.validation_methode),
    'paiement', jsonb_build_object('en_ligne', false, 'acompte_statut', r.acompte_statut),
    'litiges', litiges_info,
    'conversation', messages_info,
    'pieces_jointes', pieces,
    'historique', historique,
    'chaine', public.verifier_chaine_reservation(r.id)
  );
  empreinte := public.empreinte_paquet(paquet);

  e := public.consigner_evenement(r.id, 'cloturee',
         jsonb_build_object('identifiant', ident, 'mode', cloturer.mode, 'issue', cloturer.issue,
                            'hash_paquet', empreinte));
  insert into public.clotures (reservation_id, identifiant, mode, issue, montant_final_fcfa, paquet, hash_paquet,
                               hash_evenement)
  values (r.id, ident, cloturer.mode, cloturer.issue,
          case when cloturer.issue = 'realisee' then coalesce(r.prix_convenu_fcfa, r.estimation_fcfa) else 0 end,
          paquet, empreinte, e.hash)
  returning * into c;

  update public.reservations
     set etat_cloture = case
           when cloturer.mode = 'equipe' then 'cloturee_par_equipe'
           when jsonb_array_length(litiges_info) > 0 then 'cloturee_avec_litige'
           else 'cloturee' end,
         cloturee_le = c.cloturee_le
   where id = r.id;
  return c;
end;
$$;

/** Clôture dès que plus rien ne manque (confirmation explicite ou tacite). */
create or replace function public.cloturer_si_possible(reservation uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.reservations;
begin
  select * into r from public.reservations where id = cloturer_si_possible.reservation;
  if r.id is null or r.etat_prestation <> 'validee' or cardinality(public.raisons_de_ne_pas_cloturer(r)) > 0 then
    return false;
  end if;
  perform public.cloturer(r.id,
    case r.validation_methode when 'explicite' then 'validation' when 'tacite' then 'tacite' else 'equipe' end,
    'realisee');
  return true;
end;
$$;

/** Vérifie un dossier : empreinte du paquet, lien avec l'historique, chaîne intacte. */
create or replace function public.verifier_cloture(reservation uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  c public.clotures;
  e public.evenements_reservation;
  chaine jsonb;
begin
  select * into c from public.clotures where reservation_id = verifier_cloture.reservation;
  if c.reservation_id is null then
    return jsonb_build_object('dossier', false);
  end if;
  select * into e from public.evenements_reservation where hash = c.hash_evenement and reservation_id = c.reservation_id;
  chaine := public.verifier_chaine_reservation(c.reservation_id);
  return jsonb_build_object(
    'dossier', true,
    'paquet_intact', public.empreinte_paquet(c.paquet) = c.hash_paquet,
    'evenement_lie', e.id is not null and e.type = 'cloturee' and e.donnees ->> 'hash_paquet' = c.hash_paquet,
    'chaine', chaine,
    'intact', public.empreinte_paquet(c.paquet) = c.hash_paquet
              and e.id is not null and e.donnees ->> 'hash_paquet' = c.hash_paquet
              and (chaine ->> 'intacte')::boolean);
end;
$$;

-- ─── Transitions, posées par le serveur ──────────────────────────────────────

/**
 * Avant chaque écriture : les états ne viennent jamais de l'appli ; une
 * build qui « marque terminée » déclare la prestation ; une confirmation
 * (statut terminée) valide la prestation ; un refus ou une annulation clôt.
 */
create or replace function public.reservations_cloture_etats()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
declare
  api boolean := current_user in ('authenticated', 'anon');
begin
  if tg_op = 'INSERT' then
    if api then
      new.etat_prestation := 'a_venir';
      new.etat_cloture := 'ouverte';
      new.declaree_terminee_le := null;
      new.declaree_par := null;
      new.validation_echeance := null;
      new.validation_rappel_le := null;
      new.validee_le := null;
      new.validation_methode := null;
      new.cloturee_le := null;
    end if;
    return new;
  end if;

  if api then
    if new.etat_prestation is distinct from old.etat_prestation
       or new.etat_cloture is distinct from old.etat_cloture
       or new.declaree_terminee_le is distinct from old.declaree_terminee_le
       or new.declaree_par is distinct from old.declaree_par
       or new.validation_echeance is distinct from old.validation_echeance
       or new.validation_rappel_le is distinct from old.validation_rappel_le
       or new.validee_le is distinct from old.validee_le
       or new.validation_methode is distinct from old.validation_methode
       or new.cloturee_le is distinct from old.cloturee_le then
      raise exception 'Modification non autorisée sur cette réservation' using errcode = '42501';
    end if;
    -- Ancienne build : le prestataire « marque terminée ». Désormais, il déclare.
    if old.statut = 'confirmee' and new.statut = 'terminee'
       and exists (select 1 from public.prestataires p where p.id = old.prestataire_id and p.profil_id = auth.uid()) then
      if old.date_evenement > current_date then
        raise exception 'La prestation n''a pas encore eu lieu' using errcode = 'P0001', hint = 'pas_encore_commencee';
      end if;
      new.statut := 'confirmee';
      new.terminee_le := old.terminee_le;
      if old.etat_prestation = 'a_venir' then
        new.etat_prestation := 'declaree_terminee';
      end if;
    end if;
  end if;

  -- Déclaration (prestataire, ou constat du serveur trois jours après le créneau).
  if new.etat_prestation = 'declaree_terminee' and old.etat_prestation = 'a_venir' then
    new.declaree_terminee_le := now();
    new.declaree_par := coalesce(nullif(current_setting('presta.declaration', true), ''), 'prestataire');
    new.validation_echeance := now() + make_interval(hours => public.parametre_entier('cloture.delai_validation_heures', 72));
    new.validation_rappel_le := null;
    new.etat_cloture := case when public.litige_actif(new.id) then 'contestee' else 'en_attente' end;
  end if;

  -- Confirmation : explicite (client), tacite (échéance), ou décision de l'équipe.
  if new.statut = 'terminee' and old.statut is distinct from 'terminee' then
    new.etat_prestation := 'validee';
    new.validee_le := now();
    new.validation_methode := coalesce(nullif(current_setting('presta.validation', true), ''), 'equipe');
    new.declaree_terminee_le := coalesce(new.declaree_terminee_le, now());
    if new.etat_cloture in ('ouverte', 'en_attente') then
      new.etat_cloture := 'en_attente';
    end if;
  end if;

  if new.statut in ('refusee', 'annulee') and old.statut is distinct from new.statut then
    new.etat_prestation := 'annulee';
    if new.etat_cloture not in ('cloturee', 'cloturee_avec_litige', 'cloturee_par_equipe') then
      new.etat_cloture := 'annulee';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists reservations_cloture_etats on public.reservations;
create trigger reservations_cloture_etats
  before insert or update on public.reservations
  for each row execute function public.reservations_cloture_etats();

/** Après chaque écriture : l'historique, la notification au client, la clôture. */
create or replace function public.reservations_historique()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  langue text;
  entreprise text;
  echeance_fr text;
  echeance_en text;
begin
  if tg_op = 'INSERT' then
    perform public.consigner_evenement(new.id, 'creee', jsonb_build_object(
      'prestation', new.prestation_titre, 'date', new.date_evenement, 'estimation_fcfa', new.estimation_fcfa));
    return new;
  end if;

  if new.statut is distinct from old.statut and new.statut in ('confirmee', 'refusee', 'annulee') then
    perform public.consigner_evenement(new.id, new.statut, jsonb_build_object('avant', old.statut));
  end if;

  if new.etat_prestation = 'declaree_terminee' and old.etat_prestation = 'a_venir' then
    perform public.consigner_evenement(new.id, 'prestation_declaree',
      jsonb_build_object('par', new.declaree_par, 'echeance', new.validation_echeance));
    langue := public.langue_de(new.client_id);
    select nom_entreprise into entreprise from public.prestataires where id = new.prestataire_id;
    echeance_fr := to_char(new.validation_echeance at time zone 'Africa/Dakar', 'DD/MM/YYYY "à" HH24"h"MI');
    echeance_en := to_char(new.validation_echeance at time zone 'Africa/Dakar', 'DD/MM/YYYY "at" HH24:MI');
    insert into public.notifications (destinataire_id, type, titre, corps, reservation_id)
    values (new.client_id, 'prestation_declaree',
      public.selon_langue(langue, 'Prestation terminée ?', 'Service completed?'),
      case when new.declaree_par = 'systeme' then
        public.selon_langue(langue,
          'La prestation de ' || entreprise || ' du ' || to_char(new.date_evenement, 'DD/MM/YYYY')
            || ' est passée. Confirmez-la ou signalez un problème avant le ' || echeance_fr
            || ' ; sans réponse, elle sera confirmée.',
          'The service by ' || entreprise || ' on ' || to_char(new.date_evenement, 'DD/MM/YYYY')
            || ' is over. Confirm it or report a problem before ' || echeance_en
            || '; without a reply, it will be confirmed.')
      else
        public.selon_langue(langue,
          entreprise || ' indique avoir terminé la prestation du ' || to_char(new.date_evenement, 'DD/MM/YYYY')
            || '. Confirmez-la ou signalez un problème avant le ' || echeance_fr
            || ' ; sans réponse, elle sera confirmée.',
          entreprise || ' says the service on ' || to_char(new.date_evenement, 'DD/MM/YYYY')
            || ' is complete. Confirm it or report a problem before ' || echeance_en
            || '; without a reply, it will be confirmed.')
      end,
      new.id);
  end if;

  if new.etat_prestation = 'contestee' and old.etat_prestation is distinct from 'contestee' then
    perform public.consigner_evenement(new.id, 'prestation_contestee', '{}'::jsonb);
  end if;

  if new.etat_prestation = 'validee' and old.etat_prestation is distinct from 'validee' then
    perform public.consigner_evenement(new.id, 'prestation_validee',
      jsonb_build_object('methode', new.validation_methode), new.validation_methode);
    perform public.cloturer_si_possible(new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists reservations_a_historique on public.reservations;
create trigger reservations_a_historique
  after insert on public.reservations
  for each row execute function public.reservations_historique();
drop trigger if exists reservations_historique on public.reservations;
create trigger reservations_historique
  after update on public.reservations
  for each row execute function public.reservations_historique();

/** Le devis accepté fixe le prix : il entre dans l'historique. */
create or replace function public.propositions_historique()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.consigner_evenement(new.reservation_id, 'devis_accepte',
    jsonb_build_object('proposition', new.id, 'total_fcfa', new.total_fcfa));
  return new;
end;
$$;

drop trigger if exists propositions_historique on public.propositions;
create trigger propositions_historique
  after update of statut on public.propositions
  for each row when (new.statut = 'acceptee' and old.statut is distinct from 'acceptee')
  execute function public.propositions_historique();

/**
 * Un litige ouvert suspend la clôture (et l'acceptation tacite). Ouvert par le
 * client avant la confirmation, il rend la prestation « contestée » : c'est
 * l'équipe qui tranche (admin_cloturer_reservation), jamais l'échéance. Ouvert
 * par le prestataire, il suspend seulement : le dernier litige clos, la
 * réservation reprend son cours, avec un nouveau délai pour le client.
 */
create or replace function public.litiges_cloture()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.reservations;
begin
  select * into r from public.reservations where id = new.reservation_id;
  if tg_op = 'INSERT' then
    perform public.consigner_evenement(r.id, 'litige_ouvert', jsonb_build_object('litige', new.id, 'motif', new.motif));
    if r.etat_cloture in ('ouverte', 'en_attente') then
      update public.reservations
         set etat_cloture = 'contestee',
             etat_prestation = case when etat_prestation in ('a_venir', 'declaree_terminee') and new.ouvert_par = client_id
                                    then 'contestee' else etat_prestation end
       where id = r.id;
    end if;
    return new;
  end if;

  if old.statut in ('ouvert', 'en_examen', 'attente_infos') and new.statut in ('resolu', 'rejete', 'clos') then
    perform public.consigner_evenement(r.id, 'litige_clos', jsonb_build_object('litige', new.id, 'statut', new.statut));
    if r.etat_cloture = 'contestee' and r.etat_prestation <> 'contestee' and not public.litige_actif(r.id) then
      update public.reservations
         set etat_cloture = case when etat_prestation in ('declaree_terminee', 'validee') then 'en_attente' else 'ouverte' end,
             validation_echeance = case when etat_prestation = 'declaree_terminee'
               then greatest(validation_echeance,
                             now() + make_interval(hours => public.parametre_entier('cloture.delai_validation_heures', 72)))
               else validation_echeance end
       where id = r.id;
      perform public.cloturer_si_possible(r.id);
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists litiges_cloture on public.litiges;
create trigger litiges_cloture
  after insert or update of statut on public.litiges
  for each row execute function public.litiges_cloture();

-- ─── Ce que font les parties ─────────────────────────────────────────────────

/** États de clôture d'une réservation, pour les applis. */
create or replace function public.etat_de_cloture(r public.reservations)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'etat_prestation', r.etat_prestation, 'etat_cloture', r.etat_cloture,
    'declaree_terminee_le', r.declaree_terminee_le, 'declaree_par', r.declaree_par,
    'validation_echeance', r.validation_echeance, 'validee_le', r.validee_le,
    'validation_methode', r.validation_methode, 'cloturee_le', r.cloturee_le,
    'raisons', to_jsonb(public.raisons_de_ne_pas_cloturer(r)));
$$;

/** Le prestataire déclare la prestation terminée. Rejouée, elle ne change rien. */
create or replace function public.declarer_prestation_terminee(reservation uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.reservations;
begin
  if auth.uid() is null then
    raise exception 'Connexion requise' using errcode = '42501', hint = 'connexion_requise';
  end if;
  select * into r from public.reservations where id = declarer_prestation_terminee.reservation for update;
  if r.id is null or not exists (select 1 from public.prestataires p
                                  where p.id = r.prestataire_id and p.profil_id = auth.uid()) then
    raise exception 'Réservation introuvable' using errcode = 'P0002', hint = 'introuvable';
  end if;
  if r.etat_prestation = 'a_venir' then
    if r.statut <> 'confirmee' then
      raise exception 'Réservation non confirmée' using errcode = 'P0001', hint = 'reservation_non_confirmee';
    end if;
    if r.date_evenement > current_date then
      raise exception 'La prestation n''a pas encore eu lieu' using errcode = 'P0001', hint = 'pas_encore_commencee';
    end if;
    perform set_config('presta.declaration', 'prestataire', true);
    update public.reservations set etat_prestation = 'declaree_terminee' where id = r.id;
    perform set_config('presta.declaration', '', true);
    select * into r from public.reservations where id = r.id;
  end if;
  return public.etat_de_cloture(r);
end;
$$;

/**
 * Le client confirme la prestation déclarée : elle est validée, l'avis
 * s'ouvre, et la réservation se clôture si plus rien ne manque. Rejouée,
 * elle ne change rien.
 */
create or replace function public.valider_prestation(reservation uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.reservations;
begin
  if auth.uid() is null then
    raise exception 'Connexion requise' using errcode = '42501', hint = 'connexion_requise';
  end if;
  select * into r from public.reservations where id = valider_prestation.reservation for update;
  if r.id is null or r.client_id <> auth.uid() then
    raise exception 'Réservation introuvable' using errcode = 'P0002', hint = 'introuvable';
  end if;
  if r.etat_prestation = 'validee' then
    return public.etat_de_cloture(r);
  end if;
  if r.etat_prestation <> 'declaree_terminee' then
    raise exception 'Rien à confirmer' using errcode = 'P0001',
      hint = case when r.etat_prestation = 'contestee' then 'contestee' else 'pas_declaree' end;
  end if;
  if public.litige_actif(r.id) then
    raise exception 'Un litige est en cours' using errcode = 'P0001', hint = 'litige_actif';
  end if;
  perform set_config('presta.validation', 'explicite', true);
  update public.reservations set statut = 'terminee' where id = r.id;
  perform set_config('presta.validation', '', true);
  select * into r from public.reservations where id = r.id;
  return public.etat_de_cloture(r);
end;
$$;

/** L'historique vu par les parties : ni adresse IP, ni navigateur, ni session. */
create or replace function public.historique_reservation(reservation uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  r public.reservations;
begin
  select * into r from public.reservations where id = historique_reservation.reservation;
  if r.id is null or not public.voit_la_reservation(r) then
    raise exception 'Réservation introuvable' using errcode = 'P0002', hint = 'introuvable';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('rang', e.rang, 'type', e.type, 'le', e.cree_le, 'role', e.acteur_role,
                                        'methode', e.methode, 'hash', e.hash) order by e.rang)
      from public.evenements_reservation e where e.reservation_id = r.id), '[]'::jsonb);
end;
$$;

/** Le dossier de clôture d'une réservation, pour ses parties et l'équipe. */
create or replace function public.dossier_cloture(reservation uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  r public.reservations;
  c public.clotures;
begin
  select * into r from public.reservations where id = dossier_cloture.reservation;
  if r.id is null or not public.voit_la_reservation(r) then
    raise exception 'Réservation introuvable' using errcode = 'P0002', hint = 'introuvable';
  end if;
  select * into c from public.clotures where reservation_id = r.id;
  if c.reservation_id is null then
    return null;
  end if;
  return jsonb_build_object('identifiant', c.identifiant, 'cloturee_le', c.cloturee_le, 'mode', c.mode,
    'issue', c.issue, 'montant_final_fcfa', c.montant_final_fcfa, 'hash_paquet', c.hash_paquet,
    'paquet', c.paquet, 'verification', public.verifier_cloture(r.id));
end;
$$;

-- ─── Équipe ──────────────────────────────────────────────────────────────────

/** Tout ce que l'équipe voit de la clôture : états, historique complet, dossier, intégrité. */
create or replace function public.admin_reservation_cloture(reservation uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  r public.reservations;
  c public.clotures;
begin
  perform public.exiger('bookings.read');
  select * into r from public.reservations where id = admin_reservation_cloture.reservation;
  if r.id is null then
    raise exception 'Réservation introuvable' using errcode = 'P0002', hint = 'introuvable';
  end if;
  select * into c from public.clotures where reservation_id = r.id;
  return jsonb_build_object(
    'etat', public.etat_de_cloture(r),
    'historique', coalesce((
      select jsonb_agg(jsonb_build_object('rang', e.rang, 'type', e.type, 'le', e.cree_le, 'role', e.acteur_role,
                                          'acteur', e.acteur_id, 'methode', e.methode, 'session', e.session_id,
                                          'ip', e.ip, 'agent', e.agent, 'donnees', e.donnees, 'hash', e.hash,
                                          'hash_precedent', e.hash_precedent) order by e.rang)
        from public.evenements_reservation e where e.reservation_id = r.id), '[]'::jsonb),
    'chaine', public.verifier_chaine_reservation(r.id),
    'dossier', case when c.reservation_id is null then null else jsonb_build_object(
      'identifiant', c.identifiant, 'cloturee_le', c.cloturee_le, 'mode', c.mode, 'issue', c.issue,
      'montant_final_fcfa', c.montant_final_fcfa, 'hash_paquet', c.hash_paquet, 'hash_evenement', c.hash_evenement,
      'paquet', c.paquet) end,
    'verification', public.verifier_cloture(r.id));
end;
$$;

/**
 * L'équipe tranche une réservation qui ne se clôture pas seule (prestation
 * contestée, le plus souvent) : réalisée, ou non réalisée. Le litige doit
 * être clos d'abord ; la raison va au journal.
 */
create or replace function public.admin_cloturer_reservation(reservation uuid, issue text, raison text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  r public.reservations;
  apres public.reservations;
  texte text := nullif(btrim(coalesce(raison, '')), '');
begin
  perform public.exiger('bookings.manage');
  if texte is null or char_length(texte) < 5 or char_length(texte) > 1000 then
    raise exception 'Raison requise' using errcode = 'P0001', hint = 'raison_requise';
  end if;
  if admin_cloturer_reservation.issue not in ('realisee', 'non_realisee') then
    raise exception 'Issue inconnue' using errcode = 'P0001', hint = 'issue_inconnue';
  end if;
  select * into r from public.reservations where id = admin_cloturer_reservation.reservation for update;
  if r.id is null then
    raise exception 'Réservation introuvable' using errcode = 'P0002', hint = 'introuvable';
  end if;
  if r.etat_cloture in ('cloturee', 'cloturee_avec_litige', 'cloturee_par_equipe') then
    raise exception 'Déjà clôturée' using errcode = 'P0001', hint = 'deja_cloturee';
  end if;
  if r.statut not in ('confirmee', 'terminee') then
    raise exception 'Réservation non concernée' using errcode = 'P0001', hint = 'reservation_non_eligible';
  end if;
  if public.litige_actif(r.id) then
    raise exception 'Un litige est en cours : tranchez-le d''abord' using errcode = 'P0001', hint = 'litige_actif';
  end if;

  if admin_cloturer_reservation.issue = 'realisee' then
    if r.statut <> 'terminee' then
      perform set_config('presta.validation', 'equipe', true);
      update public.reservations set statut = 'terminee', etat_cloture = 'en_attente' where id = r.id;
      perform set_config('presta.validation', '', true);
    end if;
    perform public.cloturer(r.id, 'equipe', 'realisee');
  else
    update public.reservations set statut = 'annulee' where id = r.id;
    perform public.cloturer(r.id, 'equipe', 'non_realisee');
  end if;

  select * into apres from public.reservations where id = r.id;
  perform public.journaliser('reservation.cloturer', 'reservation', r.id::text,
    jsonb_build_object('statut', r.statut, 'etat_prestation', r.etat_prestation, 'etat_cloture', r.etat_cloture),
    jsonb_build_object('statut', apres.statut, 'etat_prestation', apres.etat_prestation,
                       'etat_cloture', apres.etat_cloture, 'issue', admin_cloturer_reservation.issue),
    texte);
  return public.etat_de_cloture(apres);
end;
$$;

-- ─── Tâche horaire ───────────────────────────────────────────────────────────

/**
 * Toutes les heures (cloturer-prestations) :
 *   1. trois jours après la fin du créneau, une prestation que personne n'a
 *      déclarée l'est par le serveur (le filet d'avant) ;
 *   2. 24 h avant l'échéance, le client est relancé, une fois ;
 *   3. à l'échéance, sans litige, la prestation est confirmée tacitement.
 */
create or replace function public.cloturer_prestations()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  nb integer := 0;
  langue text;
  entreprise text;
begin
  for r in
    select x.id from public.reservations x
     where x.statut = 'confirmee' and x.etat_prestation = 'a_venir'
       and public.fin_creneau(x) < now() - interval '3 days'
     for update skip locked
  loop
    perform set_config('presta.declaration', 'systeme', true);
    update public.reservations set etat_prestation = 'declaree_terminee' where id = r.id;
    nb := nb + 1;
  end loop;
  perform set_config('presta.declaration', '', true);

  for r in
    select x.id, x.client_id, x.prestataire_id, x.validation_echeance from public.reservations x
     where x.etat_prestation = 'declaree_terminee' and x.etat_cloture = 'en_attente'
       and x.validation_rappel_le is null
       and x.validation_echeance > now() and x.validation_echeance <= now() + interval '24 hours'
     for update skip locked
  loop
    langue := public.langue_de(r.client_id);
    select nom_entreprise into entreprise from public.prestataires where id = r.prestataire_id;
    insert into public.notifications (destinataire_id, type, titre, corps, reservation_id)
    values (r.client_id, 'validation_rappel',
      public.selon_langue(langue, 'Confirmez la prestation', 'Confirm the service'),
      public.selon_langue(langue,
        'Sans réponse de votre part d''ici le '
          || to_char(r.validation_echeance at time zone 'Africa/Dakar', 'DD/MM/YYYY "à" HH24"h"MI')
          || ', la prestation de ' || entreprise || ' sera confirmée.',
        'Without a reply from you by '
          || to_char(r.validation_echeance at time zone 'Africa/Dakar', 'DD/MM/YYYY "at" HH24:MI')
          || ', the service by ' || entreprise || ' will be confirmed.'),
      r.id);
    update public.reservations set validation_rappel_le = now() where id = r.id;
  end loop;

  for r in
    select x.id from public.reservations x
     where x.etat_prestation = 'declaree_terminee' and x.etat_cloture = 'en_attente'
       and x.validation_echeance <= now()
       and not public.litige_actif(x.id)
     for update skip locked
  loop
    perform set_config('presta.validation', 'tacite', true);
    update public.reservations set statut = 'terminee' where id = r.id;
    nb := nb + 1;
  end loop;
  perform set_config('presta.validation', '', true);
  return nb;
end;
$$;

-- ─── Notifications ───────────────────────────────────────────────────────────

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type = any (array[
  'nouvelle_demande', 'reservation_confirmee', 'reservation_refusee', 'demande_sans_reponse',
  'prestation_terminee', 'reservation_annulee', 'litige', 'rappel', 'prestation_declaree', 'validation_rappel']));

-- ─── Droits ──────────────────────────────────────────────────────────────────

revoke all on function public.empreinte_evenement(public.evenements_reservation) from public, anon, authenticated;
revoke all on function public.role_dans_reservation(public.reservations, uuid) from public, anon, authenticated;
revoke all on function public.consigner_evenement(uuid, text, jsonb, text) from public, anon, authenticated;
revoke all on function public.verifier_chaine_reservation(uuid) from public, anon, authenticated;
revoke all on function public.empreinte_paquet(jsonb) from public, anon, authenticated;
revoke all on function public.raisons_de_ne_pas_cloturer(public.reservations) from public, anon, authenticated;
revoke all on function public.voit_la_reservation(public.reservations) from public, anon, authenticated;
revoke all on function public.cloturer(uuid, text, text) from public, anon, authenticated;
revoke all on function public.cloturer_si_possible(uuid) from public, anon, authenticated;
revoke all on function public.verifier_cloture(uuid) from public, anon, authenticated;
revoke all on function public.etat_de_cloture(public.reservations) from public, anon, authenticated;
revoke all on function public.cloturer_prestations() from public, anon, authenticated;
revoke all on function public.reservations_historique() from public, anon, authenticated;
revoke all on function public.propositions_historique() from public, anon, authenticated;
revoke all on function public.litiges_cloture() from public, anon, authenticated;
revoke all on function public.historique_immuable() from public, anon, authenticated;

-- Appelée par le déclencheur invoker des réservations, aux droits de l'utilisateur.
revoke all on function public.litige_actif(uuid) from public, anon;
grant execute on function public.litige_actif(uuid) to authenticated;

revoke all on function public.peut_cloturer(uuid) from public, anon;
revoke all on function public.declarer_prestation_terminee(uuid) from public, anon;
revoke all on function public.valider_prestation(uuid) from public, anon;
revoke all on function public.historique_reservation(uuid) from public, anon;
revoke all on function public.dossier_cloture(uuid) from public, anon;
revoke all on function public.admin_reservation_cloture(uuid) from public, anon;
revoke all on function public.admin_cloturer_reservation(uuid, text, text) from public, anon;
grant execute on function public.peut_cloturer(uuid) to authenticated;
grant execute on function public.declarer_prestation_terminee(uuid) to authenticated;
grant execute on function public.valider_prestation(uuid) to authenticated;
grant execute on function public.historique_reservation(uuid) to authenticated;
grant execute on function public.dossier_cloture(uuid) to authenticated;
grant execute on function public.admin_reservation_cloture(uuid) to authenticated;
grant execute on function public.admin_cloturer_reservation(uuid, text, text) to authenticated;
