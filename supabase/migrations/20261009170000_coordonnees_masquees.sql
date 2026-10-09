-- Coordonnées masquées avant la réservation (09/10/2026) : contre le contournement.
--
-- Tant qu'aucune réservation n'est confirmée entre un client et un prestataire,
-- les numéros de téléphone, adresses e-mail, liens WhatsApp et comptes de réseaux
-- sociaux écrits dans la conversation, le message de la demande ou celui d'un devis
-- sont remplacés par « [coordonnées masquées] ». Le texte d'origine n'est pas
-- gardé. Le contrôle est en base : l'API, joignable directement, ne le contourne
-- pas, et toutes les builds de l'application en profitent sans mise à jour.
--
-- Chaque masquage est noté (`coordonnees_masquees`, sans le texte) pour la
-- modération : beaucoup de tentatives d'une même personne signalent un
-- contournement.
--
-- Quand l'acompte passera par la plateforme (lot B), la règle changera à un seul
-- endroit, `coordonnees_autorisees` : coordonnées libres une fois l'acompte payé.

/** Le texte sans coordonnées ; inchangé s'il n'en contient pas. */
create or replace function public.sans_coordonnees(t text)
returns text
language sql
immutable
parallel safe
set search_path = public
as $$
  select regexp_replace(
    regexp_replace(
      regexp_replace(
        regexp_replace(
          regexp_replace(coalesce(t, ''),
            -- Adresses e-mail.
            '[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}', '[coordonnées masquées]', 'g'),
          -- Liens directs : WhatsApp, Telegram, Instagram, Facebook, TikTok.
          '(https?://)?(www\.)?(wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com|t\.me|instagram\.com|facebook\.com|fb\.me|m\.me|tiktok\.com|snapchat\.com)/[^\s]*',
          '[coordonnées masquées]', 'gi'),
        -- Tout numéro écrit avec un indicatif (+ ou 00), sénégalais ou étranger : d'abord,
        -- pour qu'un « +33 6… » ne soit pas pris pour un fixe sénégalais coupé en deux.
        '(?<![0-9A-Za-z])(?:\+|00)\s*[1-9][0-9]{0,2}(?:[\s.-]?[0-9]){6,12}(?![0-9])', '[coordonnées masquées]', 'g'),
      -- Numéros sénégalais sans « + » (mobiles 70 à 78, fixes 33 et 30), avec ou sans 221.
      '(?<![0-9+])(?:221[\s.-]*)?(?:7[05-8]|3[03])(?:[\s.-]?[0-9]){7}(?![0-9])', '[coordonnées masquées]', 'g'),
    -- Comptes de réseaux sociaux (@pseudo), une fois les e-mails retirés.
    '(?<![A-Za-z0-9._])@[A-Za-z0-9_.]{3,30}', '[coordonnées masquées]', 'g');
$$;

/**
 * Les coordonnées peuvent-elles circuler dans cette conversation ? Oui dès
 * qu'une réservation y est confirmée (ou terminée). Lot B : remplacer par
 * « acompte payé » (`reservations.acompte_statut = 'paye'`).
 */
create or replace function public.coordonnees_autorisees(conversation uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select conversation is not null and exists (
    select 1 from public.reservations r
     where r.conversation_id = coordonnees_autorisees.conversation
       and r.statut in ('confirmee', 'terminee'));
$$;
revoke all on function public.coordonnees_autorisees(uuid) from public, anon, authenticated;
grant execute on function public.coordonnees_autorisees(uuid) to authenticated;

-- ─── Journal des masquages (sans le texte) ────────────────────────────────
create table public.coordonnees_masquees (
  id bigint generated always as identity primary key,
  cree_le timestamptz not null default now(),
  auteur_id uuid references public.profils (id) on delete cascade,
  conversation_id uuid,
  source text not null check (source in ('message', 'demande', 'devis'))
);
create index coordonnees_masquees_auteur_idx on public.coordonnees_masquees (auteur_id, cree_le desc);
create index coordonnees_masquees_date_idx on public.coordonnees_masquees (cree_le desc);
alter table public.coordonnees_masquees enable row level security;
revoke all on public.coordonnees_masquees from anon, authenticated;

create or replace function public.noter_masquage(auteur uuid, conversation uuid, source text)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.coordonnees_masquees (auteur_id, conversation_id, source) values (auteur, conversation, source);
$$;
revoke all on function public.noter_masquage(uuid, uuid, text) from public, anon, authenticated;

-- ─── Messages ───────────────────────────────────────────────────────────
-- Nom choisi pour passer avant `messages_rattacher` (ordre alphabétique) : la
-- conversation est donc déduite ici, la réservation faisant foi (voir blocages).
create or replace function public.messages_coordonnees()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  conversation uuid := new.conversation_id;
  masque text;
begin
  if new.contenu is null or (tg_op = 'UPDATE' and new.contenu is not distinct from old.contenu) then
    return new;
  end if;
  if new.reservation_id is not null then
    select r.conversation_id into conversation from public.reservations r where r.id = new.reservation_id;
  end if;
  if public.coordonnees_autorisees(conversation) then
    return new;
  end if;
  masque := public.sans_coordonnees(new.contenu);
  if masque is distinct from new.contenu then
    new.contenu := masque;
    perform public.noter_masquage(new.auteur_id, conversation, case when new.type = 'demande' then 'demande' else 'message' end);
  end if;
  return new;
end;
$$;
revoke all on function public.messages_coordonnees() from public, anon, authenticated;
drop trigger if exists messages_coordonnees on public.messages;
create trigger messages_coordonnees before insert or update of contenu on public.messages
  for each row execute function public.messages_coordonnees();

-- ─── Message de la demande ─────────────────────────────────────────────────
create or replace function public.reservations_coordonnees()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  masque text;
begin
  if new.message is null or (tg_op = 'UPDATE' and new.message is not distinct from old.message) then
    return new;
  end if;
  if public.coordonnees_autorisees(new.conversation_id) then
    return new;
  end if;
  masque := public.sans_coordonnees(new.message);
  if masque is distinct from new.message then
    new.message := masque;
    perform public.noter_masquage(new.client_id, new.conversation_id, 'demande');
  end if;
  return new;
end;
$$;
revoke all on function public.reservations_coordonnees() from public, anon, authenticated;
drop trigger if exists reservations_coordonnees on public.reservations;
create trigger reservations_coordonnees before insert or update of message on public.reservations
  for each row execute function public.reservations_coordonnees();

-- ─── Message d'un devis ────────────────────────────────────────────────────
create or replace function public.propositions_coordonnees()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  conversation uuid;
  masque text;
begin
  if new.message is null or (tg_op = 'UPDATE' and new.message is not distinct from old.message) then
    return new;
  end if;
  select r.conversation_id into conversation from public.reservations r where r.id = new.reservation_id;
  if public.coordonnees_autorisees(conversation) then
    return new;
  end if;
  masque := public.sans_coordonnees(new.message);
  if masque is distinct from new.message then
    new.message := masque;
    perform public.noter_masquage(auth.uid(), conversation, 'devis');
  end if;
  return new;
end;
$$;
revoke all on function public.propositions_coordonnees() from public, anon, authenticated;
drop trigger if exists propositions_coordonnees on public.propositions;
create trigger propositions_coordonnees before insert or update of message on public.propositions
  for each row execute function public.propositions_coordonnees();

-- ─── Modération : qui tente le plus d'échanger ses coordonnées ─────────────
create or replace function public.admin_coordonnees_masquees(jours integer default 30)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  depuis timestamptz := now() - make_interval(days => least(greatest(coalesce(jours, 30), 1), 90));
begin
  perform public.exiger('moderation.read');
  return jsonb_build_object(
    'depuis', depuis,
    'total', (select count(*) from public.coordonnees_masquees where cree_le > depuis),
    'personnes', coalesce((
      select jsonb_agg(x order by x.nombre desc, x.derniere desc)
        from (
          select c.auteur_id as profil_id,
                 coalesce(p.nom_complet, '') as nom,
                 p.role,
                 count(*) as nombre,
                 count(distinct c.conversation_id) as conversations,
                 max(c.cree_le) as derniere
            from public.coordonnees_masquees c
            left join public.profils p on p.id = c.auteur_id
           where c.cree_le > depuis
           group by c.auteur_id, p.nom_complet, p.role
           order by count(*) desc
           limit 50
        ) x), '[]'::jsonb)
  );
end;
$$;
revoke all on function public.admin_coordonnees_masquees(integer) from public, anon;
grant execute on function public.admin_coordonnees_masquees(integer) to authenticated;
