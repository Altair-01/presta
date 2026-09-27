-- Espace administrateur — lot 3 : litiges, données personnelles, sécurité et
-- sessions, statistiques, paramètres, exports.
--
-- Règles tenues :
--   - un litige a son propre fil d'échanges (parties et équipe) : la
--     conversation privée des parties reste privée ;
--   - un remboursement « proposé » est une décision consignée, pas un
--     paiement : aucun paiement ne transite encore par la plateforme ;
--   - les paramètres ne sont affichés que s'ils pilotent réellement une règle ;
--   - aucune session n'expose de jeton ; la révocation supprime la session.

-- ─── Paramètres (règles métier réellement pilotées) ────────────────────────
create table public.parametres (
  cle text primary key,
  valeur jsonb not null,
  libelle text not null,
  section text not null,
  minimum numeric,
  maximum numeric,
  maj_le timestamptz not null default now(),
  maj_par uuid
);
alter table public.parametres enable row level security;
revoke all on public.parametres from anon, authenticated;

insert into public.parametres (cle, valeur, libelle, section, minimum, maximum) values
  ('reservation.delai_reponse_heures', '48', 'Délai de réponse d''un prestataire à une demande (heures)', 'reservation', 12, 168),
  ('reservation.demandes_en_attente_max', '3', 'Demandes en attente d''un même client chez un même prestataire', 'reservation', 1, 10),
  ('moderation.signalements_par_jour', '20', 'Signalements par personne et par jour', 'moderation', 1, 100),
  ('litiges.delai_ouverture_jours', '30', 'Délai pour ouvrir un litige après la prestation (jours)', 'litiges', 1, 365),
  ('donnees.echeance_jours', '30', 'Échéance interne de traitement d''une demande sur les données (jours)', 'confidentialite', 1, 90);

create or replace function public.parametre_entier(cle text, defaut integer)
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select (p.valeur #>> '{}')::integer from public.parametres p where p.cle = parametre_entier.cle), defaut);
$$;
revoke all on function public.parametre_entier(text, integer) from public;
-- Lue par des déclencheurs qui s'exécutent avec les droits de l'utilisateur
-- (délai de réponse à la création d'une demande) : les valeurs ne sont pas
-- sensibles, la lecture est ouverte ; l'écriture passe par admin_modifier_parametre.
grant execute on function public.parametre_entier(text, integer) to anon, authenticated;

-- Les règles lisent désormais leur paramètre.
create or replace function public.reservations_guard_insert()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  -- Les traitements serveur (webhook de paiement, tâches planifiées) gardent la main.
  if auth.role() = 'service_role' or current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  new.reponse_attendue_avant := now() + make_interval(hours => public.parametre_entier('reservation.delai_reponse_heures', 48));
  new.signalee_sans_reponse_le := null;
  new.created_at := now();
  return new;
end;
$$;

create or replace function public.reservations_limiter_demandes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  en_cours int;
begin
  -- Pas d'utilisateur d'API (tâche planifiée, webhook) : aucune limite.
  if auth.uid() is null or auth.role() = 'service_role' then
    return new;
  end if;
  -- Une série compte pour une seule demande.
  if coalesce(new.serie_rang, 1) > 1 then
    return new;
  end if;
  select count(*) into en_cours
  from public.reservations
  where client_id = new.client_id
    and prestataire_id = new.prestataire_id
    and statut = 'en_attente';
  if en_cours >= public.parametre_entier('reservation.demandes_en_attente_max', 3) then
    raise exception 'Trop de demandes en attente chez ce prestataire'
      using errcode = 'P0001', hint = 'trop_de_demandes';
  end if;
  return new;
end;
$$;

create or replace function public.admin_parametres()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  perform public.exiger('settings.read');
  return coalesce((select jsonb_agg(jsonb_build_object('cle', p.cle, 'valeur', p.valeur, 'libelle', p.libelle, 'section', p.section,
                                     'minimum', p.minimum, 'maximum', p.maximum, 'maj_le', p.maj_le, 'maj_par', a.nom_complet)
                                   order by p.section, p.cle)
                     from public.parametres p left join public.profils a on a.id = p.maj_par), '[]'::jsonb);
end;
$$;

create or replace function public.admin_modifier_parametre(cle text, valeur numeric, raison text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  p public.parametres;
  motif text := nullif(left(btrim(coalesce(raison, '')), 1000), '');
begin
  perform public.exiger('settings.write');
  select * into p from public.parametres where parametres.cle = admin_modifier_parametre.cle for update;
  if not found then
    raise exception 'Paramètre inconnu' using errcode = 'P0002', hint = 'introuvable';
  end if;
  if admin_modifier_parametre.valeur is null or admin_modifier_parametre.valeur <> trunc(admin_modifier_parametre.valeur)
     or (p.minimum is not null and admin_modifier_parametre.valeur < p.minimum)
     or (p.maximum is not null and admin_modifier_parametre.valeur > p.maximum) then
    raise exception 'Valeur hors limites' using errcode = 'P0001', hint = 'hors_limites';
  end if;
  if motif is null or char_length(motif) < 5 then
    raise exception 'Raison requise' using errcode = 'P0001', hint = 'raison_requise';
  end if;
  update public.parametres
     set valeur = to_jsonb(admin_modifier_parametre.valeur::integer), maj_le = now(), maj_par = auth.uid()
   where parametres.cle = p.cle;
  perform public.journaliser('parametre.modifier', 'parametre', p.cle,
    jsonb_build_object('valeur', p.valeur), jsonb_build_object('valeur', admin_modifier_parametre.valeur::integer), motif);
end;
$$;

create or replace function public.signaler(cible_type text, cible_id uuid, motif text, details text default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  moi uuid := auth.uid();
  visee uuid;
  texte text;
  existant uuid;
begin
  if moi is null then
    raise exception 'Connexion requise' using errcode = '42501', hint = 'connexion_requise';
  end if;
  if signaler.motif not in ('arnaque', 'harcelement', 'contenu_inapproprie', 'faux_profil', 'spam', 'autre') then
    raise exception 'Motif inconnu' using errcode = 'P0001', hint = 'motif_inconnu';
  end if;

  if signaler.cible_type = 'prestataire' then
    select f.profil_id, f.nom_entreprise into visee, texte
      from public.prestataires f where f.id = signaler.cible_id and f.verifie;
  elsif signaler.cible_type = 'avis' then
    select a.client_id, format('%s/5 — %s', a.note, coalesce(a.commentaire, '')) into visee, texte
      from public.avis a where a.id = signaler.cible_id and a.masque_le is null;
  elsif signaler.cible_type = 'message' then
    select m.auteur_id,
           case when m.type = 'media' then '[' || coalesce(m.media_type, 'pièce jointe') || ']' else left(m.contenu, 2000) end
      into visee, texte
      from public.messages m
     where m.id = signaler.cible_id and public.participe_conversation(m.conversation_id);
  elsif signaler.cible_type = 'profil' then
    if public.est_contrepartie(signaler.cible_id) then
      select p.id, p.nom_complet into visee, texte from public.profils p where p.id = signaler.cible_id;
    end if;
  else
    raise exception 'Type inconnu' using errcode = 'P0001', hint = 'type_inconnu';
  end if;

  if visee is null then
    raise exception 'Introuvable' using errcode = 'P0002', hint = 'introuvable';
  end if;
  if visee = moi then
    raise exception 'Impossible de se signaler soi-même' using errcode = 'P0001', hint = 'soi_meme';
  end if;

  select s.id into existant from public.signalements s
   where s.auteur_id = moi and s.cible_type = signaler.cible_type and s.cible_id = signaler.cible_id
     and s.statut in ('ouvert', 'en_cours');
  if existant is not null then
    return existant;
  end if;
  if (select count(*) from public.signalements s where s.auteur_id = moi and s.created_at > now() - interval '1 day') >= public.parametre_entier('moderation.signalements_par_jour', 20) then
    raise exception 'Trop de signalements' using errcode = 'P0001', hint = 'trop_de_signalements';
  end if;

  insert into public.signalements (auteur_id, cible_type, cible_id, cible_profil_id, motif, details, extrait, gravite)
  values (moi, signaler.cible_type, signaler.cible_id, visee, signaler.motif,
          nullif(left(btrim(coalesce(details, '')), 2000), ''), left(texte, 2000),
          case when signaler.motif in ('arnaque', 'harcelement') then 'haute' else 'moyenne' end)
  returning id into existant;
  return existant;
end;
$$;

-- ─── Litiges ───────────────────────────────────────────────────────────────
create table public.litiges (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  maj_le timestamptz not null default now(),
  reservation_id uuid not null references public.reservations (id) on delete cascade,
  ouvert_par uuid references public.profils (id) on delete set null,
  partie_adverse uuid references public.profils (id) on delete set null,
  motif text not null check (motif in ('prestation_non_realisee', 'qualite', 'retard', 'annulation', 'paiement', 'comportement', 'autre')),
  description text not null check (char_length(description) between 10 and 4000),
  statut text not null default 'ouvert' check (statut in ('ouvert', 'en_examen', 'attente_infos', 'resolu', 'rejete', 'clos')),
  decision text check (decision is null or char_length(decision) <= 2000),
  remboursement_propose_fcfa integer check (remboursement_propose_fcfa is null or remboursement_propose_fcfa >= 0),
  traite_par uuid,
  traite_le timestamptz
);
create unique index litiges_un_ouvert_par_reservation on public.litiges (reservation_id)
  where statut in ('ouvert', 'en_examen', 'attente_infos');
create index litiges_file_idx on public.litiges (statut, created_at);
create index litiges_parties_idx on public.litiges (ouvert_par);
create index litiges_adverse_idx on public.litiges (partie_adverse);

create table public.litige_messages (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  litige_id uuid not null references public.litiges (id) on delete cascade,
  auteur_id uuid,
  auteur_role text not null check (auteur_role in ('client', 'prestataire', 'equipe')),
  contenu text not null check (char_length(contenu) between 1 and 4000),
  -- Note interne de l'équipe : jamais montrée aux parties.
  interne boolean not null default false,
  piece_chemin text check (piece_chemin is null or char_length(piece_chemin) <= 300)
);
create index litige_messages_fil_idx on public.litige_messages (litige_id, created_at);

alter table public.litiges enable row level security;
alter table public.litige_messages enable row level security;
revoke all on public.litiges, public.litige_messages from anon, authenticated;

-- Pièces jointes des litiges (preuves) : parties du litige et équipe.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('litiges', 'litiges', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

create or replace function public.partie_du_litige(litige uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.litiges l
                  where l.id = litige and auth.uid() in (l.ouvert_par, l.partie_adverse));
$$;
revoke all on function public.partie_du_litige(uuid) from public, anon;
grant execute on function public.partie_du_litige(uuid) to authenticated;

/** Premier segment d'un chemin de stockage, en identifiant ; null s'il n'en est pas un. */
create or replace function public.dossier_uuid(chemin text)
returns uuid
language sql
immutable
as $$
  select case when split_part(chemin, '/', 1) ~ '^[0-9a-fA-F-]{36}$' then split_part(chemin, '/', 1)::uuid end;
$$;

drop policy if exists litiges_depot on storage.objects;
create policy litiges_depot on storage.objects
  for insert to authenticated
  with check (bucket_id = 'litiges' and owner = auth.uid() and public.partie_du_litige(public.dossier_uuid(name)));
drop policy if exists litiges_lecture on storage.objects;
create policy litiges_lecture on storage.objects
  for select to authenticated
  using (bucket_id = 'litiges'
         and (public.partie_du_litige(public.dossier_uuid(name)) or public.a_la_permission('disputes.read')));

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type = any (array['nouvelle_demande', 'reservation_confirmee', 'reservation_refusee', 'demande_sans_reponse',
                           'prestation_terminee', 'reservation_annulee', 'litige']));

/** Notifie une partie d'un litige (dans l'app, et push par le déclencheur existant). */
create or replace function public.notifier_litige(destinataire uuid, reservation uuid, titre text, corps text)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.notifications (destinataire_id, type, titre, corps, reservation_id)
  select destinataire, 'litige', titre, corps, reservation where destinataire is not null;
$$;
revoke all on function public.notifier_litige(uuid, uuid, text, text) from public, anon, authenticated;

/**
 * Ouvrir un litige sur une réservation dont on est le client ou le
 * prestataire : confirmée, terminée ou annulée, et dans le délai paramétré
 * après la date de la prestation. Un seul litige ouvert par réservation.
 */
create or replace function public.ouvrir_litige(reservation uuid, motif text, description text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  moi uuid := auth.uid();
  r public.reservations;
  titulaire uuid;
  adverse uuid;
  texte text := nullif(left(btrim(coalesce(description, '')), 4000), '');
  nouveau uuid;
begin
  if moi is null then
    raise exception 'Connexion requise' using errcode = '42501', hint = 'connexion_requise';
  end if;
  select * into r from public.reservations where id = ouvrir_litige.reservation;
  select profil_id into titulaire from public.prestataires where id = r.prestataire_id;
  if r.id is null or moi not in (r.client_id, titulaire) then
    raise exception 'Introuvable' using errcode = 'P0002', hint = 'introuvable';
  end if;
  if r.statut not in ('confirmee', 'terminee', 'annulee') then
    raise exception 'Réservation non concernée' using errcode = 'P0001', hint = 'reservation_non_eligible';
  end if;
  if coalesce(r.date_fin, r.date_evenement) < current_date - public.parametre_entier('litiges.delai_ouverture_jours', 30) then
    raise exception 'Délai dépassé' using errcode = 'P0001', hint = 'delai_depasse';
  end if;
  if ouvrir_litige.motif not in ('prestation_non_realisee', 'qualite', 'retard', 'annulation', 'paiement', 'comportement', 'autre') then
    raise exception 'Motif inconnu' using errcode = 'P0001', hint = 'motif_inconnu';
  end if;
  if texte is null or char_length(texte) < 10 then
    raise exception 'Décrivez le problème' using errcode = 'P0001', hint = 'description_requise';
  end if;
  if exists (select 1 from public.litiges l where l.reservation_id = r.id and l.statut in ('ouvert', 'en_examen', 'attente_infos')) then
    raise exception 'Un litige est déjà ouvert' using errcode = 'P0001', hint = 'deja_ouvert';
  end if;
  adverse := case when moi = r.client_id then titulaire else r.client_id end;
  insert into public.litiges (reservation_id, ouvert_par, partie_adverse, motif, description)
  values (r.id, moi, adverse, ouvrir_litige.motif, texte)
  returning id into nouveau;
  perform public.notifier_litige(adverse, r.id, 'Litige ouvert',
    'Un litige a été ouvert sur une réservation. L''équipe Presta Konnect va l''examiner ; vous pouvez y répondre.');
  return nouveau;
end;
$$;

/** Les litiges où la personne est partie. */
create or replace function public.mes_litiges()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', l.id, 'cree_le', l.created_at, 'maj_le', l.maj_le, 'statut', l.statut, 'motif', l.motif,
    'reservation_id', l.reservation_id, 'date', r.date_evenement, 'prestation', r.prestation_titre,
    'prestataire', f.nom_entreprise, 'ouvert_par_moi', l.ouvert_par = auth.uid()
  ) order by l.maj_le desc), '[]'::jsonb)
  from public.litiges l
  join public.reservations r on r.id = l.reservation_id
  join public.prestataires f on f.id = r.prestataire_id
  where auth.uid() in (l.ouvert_par, l.partie_adverse);
$$;

/** Un litige, pour une partie : sans les notes internes de l'équipe. */
create or replace function public.mon_litige(litige uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  res jsonb;
begin
  if not public.partie_du_litige(litige) then
    raise exception 'Introuvable' using errcode = 'P0002', hint = 'introuvable';
  end if;
  select jsonb_build_object(
    'litige', jsonb_build_object('id', l.id, 'cree_le', l.created_at, 'statut', l.statut, 'motif', l.motif,
                'description', l.description, 'decision', l.decision, 'remboursement_propose_fcfa', l.remboursement_propose_fcfa,
                'reservation_id', l.reservation_id, 'ouvert_par_moi', l.ouvert_par = auth.uid()),
    'reservation', jsonb_build_object('date', r.date_evenement, 'prestation', r.prestation_titre, 'prestataire', f.nom_entreprise),
    'messages', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'le', m.created_at, 'role', m.auteur_role,
                                 'de_moi', m.auteur_id = auth.uid(), 'contenu', m.contenu, 'piece', m.piece_chemin)
                               order by m.created_at)
                          from public.litige_messages m where m.litige_id = l.id and not m.interne), '[]'::jsonb)
  ) into res
  from public.litiges l
  join public.reservations r on r.id = l.reservation_id
  join public.prestataires f on f.id = r.prestataire_id
  where l.id = litige;
  return res;
end;
$$;

create or replace function public.repondre_litige(litige uuid, contenu text, piece text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  l public.litiges;
  r public.reservations;
  texte text := nullif(left(btrim(coalesce(contenu, '')), 4000), '');
begin
  if not public.partie_du_litige(litige) then
    raise exception 'Introuvable' using errcode = 'P0002', hint = 'introuvable';
  end if;
  select * into l from public.litiges where id = litige;
  if l.statut in ('resolu', 'rejete', 'clos') then
    raise exception 'Litige clos' using errcode = 'P0001', hint = 'litige_clos';
  end if;
  if texte is null then
    raise exception 'Message vide' using errcode = 'P0001', hint = 'message_vide';
  end if;
  if piece is not null and public.dossier_uuid(piece) is distinct from l.id then
    raise exception 'Pièce invalide' using errcode = 'P0001', hint = 'piece_invalide';
  end if;
  select * into r from public.reservations where id = l.reservation_id;
  insert into public.litige_messages (litige_id, auteur_id, auteur_role, contenu, piece_chemin)
  values (l.id, auth.uid(), case when auth.uid() = r.client_id then 'client' else 'prestataire' end, texte, piece);
  update public.litiges set maj_le = now(),
         statut = case when statut = 'attente_infos' then 'en_examen' else statut end
   where id = l.id;
end;
$$;

revoke all on function public.ouvrir_litige(uuid, text, text) from public, anon;
revoke all on function public.mes_litiges() from public, anon;
revoke all on function public.mon_litige(uuid) from public, anon;
revoke all on function public.repondre_litige(uuid, text, text) from public, anon;
grant execute on function public.ouvrir_litige(uuid, text, text) to authenticated;
grant execute on function public.mes_litiges() to authenticated;
grant execute on function public.mon_litige(uuid) to authenticated;
grant execute on function public.repondre_litige(uuid, text, text) to authenticated;

-- Équipe
create or replace function public.admin_litiges(filtre_statut text default 'actifs', motif text default null,
                                                page integer default 1, taille integer default 25)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  t integer := least(greatest(coalesce(taille, 25), 1), 100);
  n integer := greatest(coalesce(page, 1), 1);
  res jsonb;
begin
  perform public.exiger('disputes.read');
  with base as (
    select l.id, l.created_at, l.maj_le, l.statut, l.motif, l.reservation_id, l.remboursement_propose_fcfa,
           o.nom_complet as ouvert_par, a.nom_complet as partie_adverse, f.nom_entreprise as prestataire,
           public.montant_reservation(r) as montant,
           (select count(*) from public.litige_messages m where m.litige_id = l.id) as messages
      from public.litiges l
      join public.reservations r on r.id = l.reservation_id
      join public.prestataires f on f.id = r.prestataire_id
      left join public.profils o on o.id = l.ouvert_par
      left join public.profils a on a.id = l.partie_adverse
     where (filtre_statut is null or (filtre_statut = 'actifs' and l.statut in ('ouvert', 'en_examen', 'attente_infos'))
            or l.statut = filtre_statut)
       and (admin_litiges.motif is null or l.motif = admin_litiges.motif)
  )
  select jsonb_build_object('total', (select count(*) from base), 'page', n, 'taille', t,
    'lignes', coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at asc, x.id)
                          from (select * from base order by created_at asc, id limit t offset (n - 1) * t) x), '[]'::jsonb))
  into res;
  return res;
end;
$$;

create or replace function public.admin_litige(litige uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  res jsonb;
begin
  perform public.exiger('disputes.read');
  select jsonb_build_object(
    'litige', to_jsonb(l) || jsonb_build_object('traite_par_nom', (select nom_complet from public.profils where id = l.traite_par)),
    'ouvert_par', (select jsonb_build_object('id', p.id, 'nom', p.nom_complet, 'statut', p.statut_compte) from public.profils p where p.id = l.ouvert_par),
    'partie_adverse', (select jsonb_build_object('id', p.id, 'nom', p.nom_complet, 'statut', p.statut_compte) from public.profils p where p.id = l.partie_adverse),
    'reservation', jsonb_build_object('id', r.id, 'date', r.date_evenement, 'statut', r.statut, 'prestation', r.prestation_titre,
                     'montant', public.montant_reservation(r), 'acompte', r.acompte_statut, 'prestataire', f.nom_entreprise,
                     'prestataire_id', f.id, 'client_id', r.client_id),
    'messages', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'le', m.created_at, 'role', m.auteur_role,
                                 'auteur', p.nom_complet, 'contenu', m.contenu, 'interne', m.interne, 'piece', m.piece_chemin)
                               order by m.created_at)
                          from public.litige_messages m left join public.profils p on p.id = m.auteur_id
                         where m.litige_id = l.id), '[]'::jsonb),
    'journal', coalesce((select jsonb_agg(jsonb_build_object('id', j.id, 'le', j.created_at, 'action', j.action,
                                 'acteur', ac.nom_complet, 'raison', j.raison, 'resultat', j.resultat) order by j.created_at desc)
                          from public.journal_admin j left join public.profils ac on ac.id = j.acteur_id
                         where j.ressource = 'litige' and j.ressource_id = l.id::text), '[]'::jsonb)
  ) into res
  from public.litiges l
  join public.reservations r on r.id = l.reservation_id
  join public.prestataires f on f.id = r.prestataire_id
  where l.id = litige;
  if res is null then
    raise exception 'Introuvable' using errcode = 'P0002', hint = 'introuvable';
  end if;
  return res;
end;
$$;

create or replace function public.admin_ecrire_litige(litige uuid, contenu text, interne boolean default false)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  l public.litiges;
  texte text := nullif(left(btrim(coalesce(contenu, '')), 4000), '');
begin
  perform public.exiger('disputes.manage');
  select * into l from public.litiges where id = litige;
  if not found then
    raise exception 'Introuvable' using errcode = 'P0002', hint = 'introuvable';
  end if;
  if texte is null then
    raise exception 'Message vide' using errcode = 'P0001', hint = 'message_vide';
  end if;
  insert into public.litige_messages (litige_id, auteur_id, auteur_role, contenu, interne)
  values (l.id, auth.uid(), 'equipe', texte, coalesce(admin_ecrire_litige.interne, false));
  update public.litiges set maj_le = now() where id = l.id;
  perform public.journaliser(case when admin_ecrire_litige.interne then 'litige.note_interne' else 'litige.message' end, 'litige', l.id::text);
  if not coalesce(admin_ecrire_litige.interne, false) then
    perform public.notifier_litige(l.ouvert_par, l.reservation_id, 'Litige : message de l''équipe', left(texte, 140));
    perform public.notifier_litige(l.partie_adverse, l.reservation_id, 'Litige : message de l''équipe', left(texte, 140));
  end if;
end;
$$;

create or replace function public.admin_decider_litige(litige uuid, statut text, decision text default null,
                                                       remboursement_propose integer default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  l public.litiges;
  texte text := nullif(left(btrim(coalesce(admin_decider_litige.decision, '')), 2000), '');
begin
  perform public.exiger('disputes.manage');
  select * into l from public.litiges where id = litige for update;
  if not found then
    raise exception 'Introuvable' using errcode = 'P0002', hint = 'introuvable';
  end if;
  if admin_decider_litige.statut not in ('en_examen', 'attente_infos', 'resolu', 'rejete', 'clos') then
    raise exception 'Statut invalide' using errcode = 'P0001', hint = 'statut_invalide';
  end if;
  if admin_decider_litige.statut in ('resolu', 'rejete', 'clos', 'attente_infos') and (texte is null or char_length(texte) < 5) then
    raise exception 'Décision requise' using errcode = 'P0001', hint = 'raison_requise';
  end if;
  if remboursement_propose is not null and remboursement_propose < 0 then
    raise exception 'Montant invalide' using errcode = 'P0001', hint = 'hors_limites';
  end if;
  update public.litiges
     set statut = admin_decider_litige.statut,
         decision = coalesce(texte, litiges.decision),
         remboursement_propose_fcfa = coalesce(remboursement_propose, litiges.remboursement_propose_fcfa),
         traite_par = auth.uid(),
         traite_le = case when admin_decider_litige.statut in ('resolu', 'rejete', 'clos') then now() else litiges.traite_le end,
         maj_le = now()
   where id = l.id;
  perform public.journaliser('litige.' || admin_decider_litige.statut, 'litige', l.id::text,
    jsonb_build_object('statut', l.statut, 'remboursement_propose', l.remboursement_propose_fcfa),
    jsonb_build_object('statut', admin_decider_litige.statut, 'remboursement_propose', coalesce(remboursement_propose, l.remboursement_propose_fcfa)),
    texte);
  if texte is not null then
    insert into public.litige_messages (litige_id, auteur_id, auteur_role, contenu)
    values (l.id, auth.uid(), 'equipe', texte);
    perform public.notifier_litige(l.ouvert_par, l.reservation_id, 'Litige : décision de l''équipe', left(texte, 140));
    perform public.notifier_litige(l.partie_adverse, l.reservation_id, 'Litige : décision de l''équipe', left(texte, 140));
  end if;
end;
$$;

-- ─── Données personnelles ──────────────────────────────────────────────────
create table public.demandes_donnees (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  profil_id uuid references public.profils (id) on delete set null,
  -- Adresse de contact, pour une demande reçue par e-mail (compte absent ou inconnu).
  email text check (email is null or char_length(email) <= 254),
  type text not null check (type in ('acces', 'export', 'rectification', 'suppression', 'opposition', 'autre')),
  origine text not null default 'email' check (origine in ('email', 'application', 'automatique')),
  statut text not null default 'recue' check (statut in ('recue', 'en_cours', 'traitee', 'refusee')),
  echeance date not null,
  details text check (details is null or char_length(details) <= 4000),
  reponse text check (reponse is null or char_length(reponse) <= 4000),
  cree_par uuid,
  traite_par uuid,
  traite_le timestamptz
);
create index demandes_donnees_file_idx on public.demandes_donnees (statut, echeance);
alter table public.demandes_donnees enable row level security;
revoke all on public.demandes_donnees from anon, authenticated;

/** Trace d'une suppression en libre-service (sans rien d'identifiant : le compte n'existe plus). */
create or replace function public.consigner_suppression_compte(mode text)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.demandes_donnees (type, origine, statut, echeance, details, traite_le)
  values ('suppression', 'automatique', 'traitee', current_date,
          case when mode = 'anonymise' then 'Suppression en libre-service : compte anonymisé (historique de réservations conservé pour l''autre partie).'
               else 'Suppression en libre-service : compte et données effacés.' end,
          now());
$$;
revoke all on function public.consigner_suppression_compte(text) from public, anon, authenticated;
grant execute on function public.consigner_suppression_compte(text) to service_role;

create or replace function public.admin_demandes_donnees(filtre_statut text default 'actives', filtre_type text default null,
                                                         page integer default 1, taille integer default 25)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  t integer := least(greatest(coalesce(taille, 25), 1), 100);
  n integer := greatest(coalesce(page, 1), 1);
  res jsonb;
begin
  perform public.exiger('privacy.read');
  with base as (
    select d.*, p.nom_complet as profil_nom, c.nom_complet as cree_par_nom, tp.nom_complet as traite_par_nom
      from public.demandes_donnees d
      left join public.profils p on p.id = d.profil_id
      left join public.profils c on c.id = d.cree_par
      left join public.profils tp on tp.id = d.traite_par
     where (filtre_statut is null or (filtre_statut = 'actives' and d.statut in ('recue', 'en_cours')) or d.statut = filtre_statut)
       and (filtre_type is null or d.type = filtre_type)
  )
  select jsonb_build_object('total', (select count(*) from base), 'page', n, 'taille', t,
    'lignes', coalesce((select jsonb_agg(to_jsonb(x) order by x.echeance asc, x.created_at asc)
                          from (select * from base order by echeance asc, created_at asc limit t offset (n - 1) * t) x), '[]'::jsonb))
  into res;
  return res;
end;
$$;

/** Consigner une demande reçue hors application (e-mail, courrier). */
create or replace function public.admin_creer_demande_donnees(email text, type text, details text default null)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  personne uuid;
  nouvelle uuid;
  adresse text := lower(nullif(btrim(coalesce(admin_creer_demande_donnees.email, '')), ''));
begin
  perform public.exiger('privacy.manage');
  if adresse is null or adresse !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'Adresse invalide' using errcode = 'P0001', hint = 'adresse_invalide';
  end if;
  if admin_creer_demande_donnees.type not in ('acces', 'export', 'rectification', 'suppression', 'opposition', 'autre') then
    raise exception 'Type inconnu' using errcode = 'P0001', hint = 'type_inconnu';
  end if;
  select u.id into personne from auth.users u where lower(u.email) = adresse;
  insert into public.demandes_donnees (profil_id, email, type, origine, echeance, details, cree_par)
  values (personne, adresse, admin_creer_demande_donnees.type, 'email',
          current_date + public.parametre_entier('donnees.echeance_jours', 30),
          nullif(left(btrim(coalesce(admin_creer_demande_donnees.details, '')), 4000), ''), auth.uid())
  returning id into nouvelle;
  perform public.journaliser('donnees.consigner', 'demande_donnees', nouvelle::text, null,
    jsonb_build_object('type', admin_creer_demande_donnees.type, 'compte_trouve', personne is not null));
  return nouvelle;
end;
$$;

create or replace function public.admin_traiter_demande_donnees(demande uuid, statut text, reponse text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  d public.demandes_donnees;
  texte text := nullif(left(btrim(coalesce(admin_traiter_demande_donnees.reponse, '')), 4000), '');
begin
  perform public.exiger('privacy.manage');
  select * into d from public.demandes_donnees where id = demande for update;
  if not found then
    raise exception 'Introuvable' using errcode = 'P0002', hint = 'introuvable';
  end if;
  if admin_traiter_demande_donnees.statut not in ('en_cours', 'traitee', 'refusee') then
    raise exception 'Statut invalide' using errcode = 'P0001', hint = 'statut_invalide';
  end if;
  if admin_traiter_demande_donnees.statut in ('traitee', 'refusee') and (texte is null or char_length(texte) < 5) then
    raise exception 'Réponse requise' using errcode = 'P0001', hint = 'raison_requise';
  end if;
  update public.demandes_donnees
     set statut = admin_traiter_demande_donnees.statut,
         reponse = coalesce(texte, demandes_donnees.reponse),
         traite_par = auth.uid(),
         traite_le = case when admin_traiter_demande_donnees.statut in ('traitee', 'refusee') then now() else demandes_donnees.traite_le end
   where id = d.id;
  perform public.journaliser('donnees.' || admin_traiter_demande_donnees.statut, 'demande_donnees', d.id::text,
    jsonb_build_object('statut', d.statut), jsonb_build_object('statut', admin_traiter_demande_donnees.statut), texte);
end;
$$;

/**
 * Export des données d'une personne, pour répondre à SA demande d'accès ou de
 * portabilité (en cours de traitement) : c'est le seul cadre dans lequel
 * l'équipe voit les messages que la personne a écrits. Journalisé.
 */
create or replace function public.admin_exporter_donnees(demande uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  d public.demandes_donnees;
  personne uuid;
  res jsonb;
begin
  perform public.exiger('privacy.manage');
  select * into d from public.demandes_donnees where id = demande;
  if not found then
    raise exception 'Introuvable' using errcode = 'P0002', hint = 'introuvable';
  end if;
  if d.type not in ('acces', 'export') or d.statut <> 'en_cours' or d.profil_id is null then
    raise exception 'Export réservé à une demande d''accès ou de portabilité en cours, liée à un compte'
      using errcode = 'P0001', hint = 'export_non_autorise';
  end if;
  personne := d.profil_id;
  select jsonb_build_object(
    'genere_le', now(),
    'compte', (select jsonb_build_object('email', u.email, 'inscrit_le', u.created_at, 'derniere_connexion', u.last_sign_in_at)
                 from auth.users u where u.id = personne),
    'profil', (select to_jsonb(p) - 'statut_motif' from public.profils p where p.id = personne),
    'contact', (select to_jsonb(c) from public.profils_contact c where c.profil_id = personne),
    'fiche_prestataire', (select to_jsonb(f) - 'recherche_texte' - 'recherche_zone' from public.prestataires f where f.profil_id = personne),
    'reservations', coalesce((select jsonb_agg(to_jsonb(r) order by r.created_at) from public.reservations r
                               where r.client_id = personne
                                  or r.prestataire_id in (select id from public.prestataires where profil_id = personne)), '[]'::jsonb),
    'avis_ecrits', coalesce((select jsonb_agg(jsonb_build_object('note', a.note, 'commentaire', a.commentaire, 'le', a.created_at))
                              from public.avis a where a.client_id = personne), '[]'::jsonb),
    'favoris', coalesce((select jsonb_agg(f.prestataire_id) from public.favoris f where f.profil_id = personne), '[]'::jsonb),
    'messages_ecrits', coalesce((select jsonb_agg(jsonb_build_object('le', m.created_at, 'type', m.type, 'contenu', m.contenu) order by m.created_at)
                                  from public.messages m where m.auteur_id = personne), '[]'::jsonb),
    'notifications', coalesce((select jsonb_agg(jsonb_build_object('le', n.created_at, 'titre', n.titre, 'corps', n.corps) order by n.created_at)
                                from public.notifications n where n.destinataire_id = personne), '[]'::jsonb)
  ) into res;
  perform public.journaliser('donnees.exporter', 'demande_donnees', d.id::text, null,
    jsonb_build_object('profil', personne));
  return res;
end;
$$;

-- ─── Sécurité et sessions ──────────────────────────────────────────────────
/** Sessions d'un compte : appareil, adresse, dates. Jamais de jeton. */
create or replace function public.admin_sessions(personne uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  perform public.exiger('security.read');
  return coalesce((select jsonb_agg(jsonb_build_object('id', s.id, 'creee_le', s.created_at,
                                    'active_le', coalesce(s.refreshed_at::timestamptz, s.updated_at),
                                    'agent', s.user_agent, 'ip', host(s.ip), 'niveau', s.aal, 'expire_le', s.not_after)
                                  order by coalesce(s.refreshed_at::timestamptz, s.updated_at) desc nulls last)
                     from auth.sessions s where s.user_id = personne), '[]'::jsonb);
end;
$$;

/** Révoque une session, ou toutes : la personne est déconnectée au plus tard à l'expiration de son jeton (1 h). */
create or replace function public.admin_revoquer_sessions(personne uuid, session uuid default null, raison text default null)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  nb integer;
  motif text := nullif(left(btrim(coalesce(raison, '')), 1000), '');
begin
  perform public.exiger('sessions.revoke');
  if personne = auth.uid() then
    raise exception 'Action impossible sur son propre compte' using errcode = 'P0001', hint = 'soi_meme';
  end if;
  if exists (select 1 from public.admin_membres where profil_id = personne) and not public.a_la_permission('admins.manage') then
    raise exception 'Compte de l''équipe' using errcode = '42501', hint = 'permission_refusee';
  end if;
  if motif is null or char_length(motif) < 5 then
    raise exception 'Raison requise' using errcode = 'P0001', hint = 'raison_requise';
  end if;
  delete from auth.sessions s
   where s.user_id = personne and (admin_revoquer_sessions.session is null or s.id = admin_revoquer_sessions.session);
  get diagnostics nb = row_count;
  perform public.journaliser('sessions.revoquer', 'profil', personne::text, null,
    jsonb_build_object('sessions', nb, 'toutes', admin_revoquer_sessions.session is null), motif);
  return nb;
end;
$$;

/**
 * Tableau de sécurité : événements d'authentification (journal de Supabase
 * Auth), comptes sanctionnés, changements de droits, refus, alertes.
 * Les tentatives de connexion échouées ne sont pas journalisées par
 * Supabase Auth : elles ne sont pas affichées.
 */
create or replace function public.admin_securite(du date, au date)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  debut timestamptz := least(du, au);
  fin timestamptz := greatest(du, au) + 1;
begin
  perform public.exiger('security.read');
  return jsonb_build_object(
    'evenements', coalesce((select jsonb_object_agg(x.action, x.nombre) from (
        select e.payload ->> 'action' as action, count(*) as nombre
          from auth.audit_log_entries e
         where e.created_at >= debut and e.created_at < fin
           and e.payload ->> 'action' in ('login', 'logout', 'user_signedup', 'user_recovery_requested',
                                          'user_updated_password', 'user_deleted', 'token_revoked')
         group by 1) x), '{}'::jsonb),
    'recuperations_repetees', coalesce((select jsonb_agg(jsonb_build_object('email', x.email, 'nombre', x.nombre) order by x.nombre desc) from (
        select e.payload -> 'traits' ->> 'user_email' as email, count(*) as nombre
          from auth.audit_log_entries e
         where e.created_at > now() - interval '24 hours' and e.payload ->> 'action' = 'user_recovery_requested'
         group by 1 having count(*) >= 5) x), '[]'::jsonb),
    'adresses_multi_comptes', coalesce((select jsonb_agg(jsonb_build_object('ip', x.ip, 'comptes', x.comptes) order by x.comptes desc) from (
        select e.ip_address as ip, count(distinct e.payload ->> 'actor_id') as comptes
          from auth.audit_log_entries e
         where e.created_at > now() - interval '24 hours' and e.payload ->> 'action' = 'login' and e.ip_address <> ''
         group by 1 having count(distinct e.payload ->> 'actor_id') >= 5) x), '[]'::jsonb),
    'comptes_sanctionnes', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'nom', p.nom_complet, 'statut', p.statut_compte,
                                       'depuis', p.statut_depuis, 'motif', p.statut_motif) order by p.statut_depuis desc)
                                     from public.profils p where p.statut_compte <> 'actif'), '[]'::jsonb),
    'journal_sensible', coalesce((select jsonb_agg(jsonb_build_object('id', j.id, 'le', j.created_at, 'action', j.action,
                                    'acteur', a.nom_complet, 'ressource', j.ressource, 'ressource_id', j.ressource_id, 'resultat', j.resultat,
                                    'raison', j.raison) order by j.created_at desc)
                                  from (select * from public.journal_admin
                                         where created_at >= debut and created_at < fin
                                           and (action like 'equipe.%' or action like 'compte.%' or action = 'sessions.revoquer'
                                                or action = 'parametre.modifier' or resultat <> 'succes')
                                         order by created_at desc limit 50) j
                                  left join public.profils a on a.id = j.acteur_id), '[]'::jsonb),
    'sessions_actives', (select count(*) from auth.sessions s where coalesce(s.not_after, now() + interval '1 day') > now()),
    'comptes_equipe', (select count(*) from public.admin_membres)
  );
end;
$$;

-- ─── Statistiques ──────────────────────────────────────────────────────────
/** Indicateurs détaillés, chacun calculé sur des données réelles de la période. */
create or replace function public.admin_statistiques(du date, au date)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  debut timestamptz := least(du, au);
  fin timestamptz := greatest(du, au) + 1;
begin
  perform public.exiger('analytics.read');
  return jsonb_build_object(
    'inscriptions', jsonb_build_object(
      'clients', (select count(*) from public.profils where role = 'client' and created_at >= debut and created_at < fin),
      'prestataires', (select count(*) from public.profils where role = 'prestataire' and created_at >= debut and created_at < fin)),
    'conversations', jsonb_build_object(
      'ouvertes', (select count(*) from public.conversations where created_at >= debut and created_at < fin),
      'avec_demande', (select count(*) from public.conversations c where c.created_at >= debut and c.created_at < fin
                         and exists (select 1 from public.reservations r where r.conversation_id = c.id))),
    'clients', jsonb_build_object(
      'avec_reservation', (select count(distinct client_id) from public.reservations where created_at >= debut and created_at < fin),
      'recurrents', (select count(*) from (select client_id from public.reservations where created_at >= debut and created_at < fin
                                             group by client_id having count(*) >= 2) x)),
    'reservations_par_statut', coalesce((select jsonb_object_agg(x.statut, x.nombre) from (
        select statut, count(*) as nombre from public.reservations where created_at >= debut and created_at < fin group by 1) x), '{}'::jsonb),
    'annulations_equipe', (select count(*) from public.journal_admin where action = 'reservation.annuler' and created_at >= debut and created_at < fin),
    'par_famille', coalesce((select jsonb_agg(to_jsonb(x) order by x.demandes desc) from (
        select coalesce(fam.label, m.label) as famille, count(*) as demandes,
               count(*) filter (where r.statut in ('confirmee', 'terminee')) as confirmees,
               coalesce(sum(public.montant_reservation(r)) filter (where r.statut = 'terminee'), 0) as volume
          from public.reservations r
          join public.prestataires f on f.id = r.prestataire_id
          join public.categories m on m.id = f.category_id
          left join public.categories fam on fam.id = m.parent_id
         where r.created_at >= debut and r.created_at < fin
         group by 1) x), '[]'::jsonb),
    'par_region', coalesce((select jsonb_agg(to_jsonb(x) order by x.demandes desc) from (
        select coalesce(rg.nom, f.region) as region, count(*) as demandes,
               coalesce(sum(public.montant_reservation(r)) filter (where r.statut = 'terminee'), 0) as volume
          from public.reservations r
          join public.prestataires f on f.id = r.prestataire_id
          left join public.regions rg on rg.code = f.region
         where r.created_at >= debut and r.created_at < fin
         group by 1) x), '[]'::jsonb),
    'meilleurs_prestataires', coalesce((select jsonb_agg(to_jsonb(x) order by x.terminees desc, x.nom) from (
        select f.id, f.nom_entreprise as nom, count(*) filter (where r.statut = 'terminee') as terminees,
               coalesce(sum(public.montant_reservation(r)) filter (where r.statut = 'terminee'), 0) as volume
          from public.reservations r join public.prestataires f on f.id = r.prestataire_id
         where r.created_at >= debut and r.created_at < fin
         group by f.id, f.nom_entreprise
         having count(*) filter (where r.statut = 'terminee') > 0
         order by 3 desc limit 10) x), '[]'::jsonb),
    'avis', (select jsonb_build_object('nombre', count(*), 'moyenne', round(avg(note), 2))
               from public.avis where created_at >= debut and created_at < fin and masque_le is null)
  );
end;
$$;

-- ─── Exports ───────────────────────────────────────────────────────────────
/** Lignes à exporter (10 000 au plus), selon la permission de lecture du type. Journalisé. */
create or replace function public.admin_exporter(type text, du date default null, au date default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  res jsonb;
  debut timestamptz := coalesce(du, '2000-01-01'::date);
  fin timestamptz := coalesce(au, current_date) + 1;
begin
  perform public.exiger('exports.run');
  if admin_exporter.type = 'utilisateurs' then
    perform public.exiger('users.read');
    select coalesce(jsonb_agg(to_jsonb(x) order by x.inscrit_le), '[]'::jsonb) into res from (
      select p.id, p.nom_complet as nom, u.email, p.role, p.statut_compte as statut, p.created_at as inscrit_le, u.last_sign_in_at as derniere_connexion
        from public.profils p join auth.users u on u.id = p.id
       where p.created_at >= debut and p.created_at < fin
       order by p.created_at limit 10000) x;
  elsif admin_exporter.type = 'prestataires' then
    perform public.exiger('providers.read');
    select coalesce(jsonb_agg(to_jsonb(x) order by x.inscrit_le), '[]'::jsonb) into res from (
      select f.id, f.nom_entreprise as nom, m.label as metier, f.ville, f.region, f.verifie, v.statut as verification,
             p.statut_compte as statut, f.created_at as inscrit_le, s.note_moyenne as note, coalesce(s.nb_avis, 0) as nb_avis
        from public.prestataires f
        join public.profils p on p.id = f.profil_id
        join public.categories m on m.id = f.category_id
        left join public.verifications v on v.prestataire_id = f.id
        left join public.prestataires_stats s on s.prestataire_id = f.id
       where f.created_at >= debut and f.created_at < fin
       order by f.created_at limit 10000) x;
  elsif admin_exporter.type = 'reservations' then
    if not (public.a_la_permission('bookings.read') or public.a_la_permission('payments.read')) then
      raise exception 'Permission refusée : bookings.read' using errcode = '42501', hint = 'permission_refusee';
    end if;
    select coalesce(jsonb_agg(to_jsonb(x) order by x.creee_le), '[]'::jsonb) into res from (
      select r.id, r.created_at as creee_le, r.date_evenement as date, r.statut, r.acompte_statut as acompte,
             public.montant_reservation(r) as montant_declare, r.prestation_titre as prestation,
             c.nom_complet as client, f.nom_entreprise as prestataire
        from public.reservations r
        join public.profils c on c.id = r.client_id
        join public.prestataires f on f.id = r.prestataire_id
       where r.created_at >= debut and r.created_at < fin
       order by r.created_at limit 10000) x;
  elsif admin_exporter.type = 'journal' then
    perform public.exiger('audit.read');
    select coalesce(jsonb_agg(to_jsonb(x) order by x.le), '[]'::jsonb) into res from (
      select j.id, j.created_at as le, a.nom_complet as acteur, j.acteur_role as role, j.action, j.ressource, j.ressource_id,
             j.raison, j.resultat, j.ip
        from public.journal_admin j left join public.profils a on a.id = j.acteur_id
       where j.created_at >= debut and j.created_at < fin
       order by j.created_at limit 10000) x;
  else
    raise exception 'Type inconnu' using errcode = 'P0001', hint = 'type_inconnu';
  end if;
  perform public.journaliser('export.' || admin_exporter.type, 'export', admin_exporter.type, null,
    jsonb_build_object('lignes', jsonb_array_length(res), 'du', du, 'au', au));
  return res;
end;
$$;

-- ─── Actions requises et indicateurs : litiges et demandes ─────────────────
create or replace function public.admin_actions_requises()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  res jsonb := '[]'::jsonb;
begin
  if not public.is_admin() then
    raise exception 'Permission refusée' using errcode = '42501', hint = 'permission_refusee';
  end if;
  if public.a_la_permission('moderation.read') then
    res := res || jsonb_build_object('cle', 'signalements_urgents', 'gravite', 'haute',
      'nombre', (select count(*) from public.signalements where statut in ('ouvert', 'en_cours') and gravite in ('haute', 'critique')),
      'plus_ancien', (select min(created_at) from public.signalements where statut in ('ouvert', 'en_cours') and gravite in ('haute', 'critique')));
    res := res || jsonb_build_object('cle', 'signalements', 'gravite', 'moyenne',
      'nombre', (select count(*) from public.signalements where statut in ('ouvert', 'en_cours') and gravite in ('faible', 'moyenne')),
      'plus_ancien', (select min(created_at) from public.signalements where statut in ('ouvert', 'en_cours') and gravite in ('faible', 'moyenne')));
  end if;
  if public.a_la_permission('disputes.read') then
    res := res || jsonb_build_object('cle', 'litiges', 'gravite', 'haute',
      'nombre', (select count(*) from public.litiges where statut in ('ouvert', 'en_examen', 'attente_infos')),
      'plus_ancien', (select min(created_at) from public.litiges where statut in ('ouvert', 'en_examen', 'attente_infos')));
  end if;
  if public.a_la_permission('privacy.read') then
    res := res || jsonb_build_object('cle', 'demandes_donnees', 'gravite',
      case when exists (select 1 from public.demandes_donnees where statut in ('recue', 'en_cours') and echeance <= current_date + 7)
           then 'haute' else 'moyenne' end,
      'nombre', (select count(*) from public.demandes_donnees where statut in ('recue', 'en_cours')),
      'plus_ancien', (select min(created_at) from public.demandes_donnees where statut in ('recue', 'en_cours')));
  end if;
  if public.a_la_permission('providers.read') then
    res := res || jsonb_build_object('cle', 'dossiers_a_examiner', 'gravite', 'moyenne',
      'nombre', (select count(*) from public.verifications where statut = 'soumise'),
      'plus_ancien', (select min(soumise_le) from public.verifications where statut = 'soumise'));
  end if;
  if public.a_la_permission('bookings.read') then
    res := res || jsonb_build_object('cle', 'demandes_sans_reponse', 'gravite', 'haute',
      'nombre', (select count(*) from public.reservations
                  where statut = 'en_attente' and signalee_sans_reponse_le is not null),
      'plus_ancien', (select min(signalee_sans_reponse_le) from public.reservations
                       where statut = 'en_attente' and signalee_sans_reponse_le is not null));
  end if;
  if public.a_la_permission('notifications.read') then
    res := res || jsonb_build_object('cle', 'push_en_erreur', 'gravite', 'faible',
      'nombre', (select count(*) from public.envois_push where statut in ('erreur', 'partiel') and created_at > now() - interval '24 hours'),
      'plus_ancien', (select min(created_at) from public.envois_push where statut in ('erreur', 'partiel') and created_at > now() - interval '24 hours'));
  end if;
  if public.a_la_permission('users.read') then
    res := res || jsonb_build_object('cle', 'comptes_sanctionnes', 'gravite', 'faible',
      'nombre', (select count(*) from public.profils where statut_compte <> 'actif'),
      'plus_ancien', (select min(statut_depuis) from public.profils where statut_compte <> 'actif'));
  end if;
  return res;
end;
$$;

create or replace function public.admin_indicateurs_contenu(du date, au date)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  perform public.exiger('dashboard.read');
  return jsonb_build_object(
    'signalements_ouverts', (select count(*) from public.signalements where statut in ('ouvert', 'en_cours')),
    'signalements_periode', (select count(*) from public.signalements where created_at >= du and created_at < au + 1),
    'avis_masques', (select count(*) from public.avis where masque_le is not null),
    'litiges_ouverts', (select count(*) from public.litiges where statut in ('ouvert', 'en_examen', 'attente_infos')),
    'litiges_periode', (select count(*) from public.litiges where created_at >= du and created_at < au + 1),
    'remboursements_proposes', (select coalesce(sum(remboursement_propose_fcfa), 0) from public.litiges
                                 where remboursement_propose_fcfa is not null and created_at >= du and created_at < au + 1)
  );
end;
$$;

-- ─── Droits d'exécution ────────────────────────────────────────────────────
do $$
declare
  f text;
begin
  foreach f in array array[
    'admin_parametres()', 'admin_modifier_parametre(text, numeric, text)',
    'admin_litiges(text, text, integer, integer)', 'admin_litige(uuid)', 'admin_ecrire_litige(uuid, text, boolean)',
    'admin_decider_litige(uuid, text, text, integer)',
    'admin_demandes_donnees(text, text, integer, integer)', 'admin_creer_demande_donnees(text, text, text)',
    'admin_traiter_demande_donnees(uuid, text, text)', 'admin_exporter_donnees(uuid)',
    'admin_sessions(uuid)', 'admin_revoquer_sessions(uuid, uuid, text)', 'admin_securite(date, date)',
    'admin_statistiques(date, date)', 'admin_exporter(text, date, date)',
    'admin_actions_requises()', 'admin_indicateurs_contenu(date, date)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end;
$$;
