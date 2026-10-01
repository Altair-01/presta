-- Bloquer une personne.
--
-- Apple l'exige des applications où les utilisateurs échangent entre eux
-- (règle 1.2 : signaler un contenu, et bloquer un utilisateur abusif).
-- « Signaler » existait ; bloquer s'y ajoute, pour tous, des deux côtés :
-- un client peut bloquer un prestataire, et l'inverse.
--
-- Un blocage coupe le lien dans les deux sens : plus de message, de photo ni
-- de devis dans la conversation, plus de nouvelle demande de réservation, plus
-- de nouvelle conversation. L'historique reste lisible. Seul l'auteur du
-- blocage le voit et peut le lever ; la personne bloquée apprend seulement
-- qu'elle ne peut plus écrire. Les contrôles vivent dans des déclencheurs du
-- serveur : une application modifiée n'y échappe pas.

create table public.blocages (
  bloqueur_id uuid not null references public.profils (id) on delete cascade,
  bloque_id uuid not null references public.profils (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (bloqueur_id, bloque_id),
  constraint blocages_pas_soi_meme check (bloqueur_id <> bloque_id)
);
create index blocages_bloque_idx on public.blocages (bloque_id);

alter table public.blocages enable row level security;

create policy "blocages_lecture_auteur" on public.blocages
  for select to authenticated using (bloqueur_id = auth.uid());
create policy "blocages_ajout_auteur" on public.blocages
  for insert to authenticated with check (bloqueur_id = auth.uid());
create policy "blocages_retrait_auteur" on public.blocages
  for delete to authenticated using (bloqueur_id = auth.uid());

revoke all on public.blocages from anon, authenticated;
grant select, insert, delete on public.blocages to authenticated;

/** Un blocage entre deux personnes, dans un sens ou dans l'autre. */
create or replace function public.bloque_entre(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.blocages
     where (bloqueur_id = a and bloque_id = b)
        or (bloqueur_id = b and bloque_id = a)
  );
$$;
-- Réservée aux contrôles du serveur : elle dirait qui a bloqué qui.
revoke all on function public.bloque_entre(uuid, uuid) from public, anon, authenticated;

-- ─── Messages : plus rien d'écrit entre deux personnes bloquées ─────────
-- La carte de demande (« demande ») naît d'une réservation, déjà refusée plus
-- bas ; les autres types sont écrits par l'une ou l'autre.
--
-- Un message adressé à une réservation (devis, réponse à un devis) ne reçoit
-- sa conversation qu'au déclencheur messages_rattacher, qui passe après
-- celui-ci (ordre alphabétique) : la conversation se déduit donc ici comme
-- là-bas, la réservation faisant foi.
create or replace function public.messages_blocage()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  conv record;
begin
  if new.type = 'demande' then
    return new;
  end if;
  select c.client_id, p.profil_id as prestataire
    into conv
    from public.conversations c
    join public.prestataires p on p.id = c.prestataire_id
   where c.id = case when new.reservation_id is not null
                     then (select r.conversation_id from public.reservations r where r.id = new.reservation_id)
                     else new.conversation_id end;
  if conv.client_id is not null and public.bloque_entre(conv.client_id, conv.prestataire) then
    raise exception 'Vous ne pouvez plus écrire dans cette conversation' using errcode = 'P0001', hint = 'bloque';
  end if;
  return new;
end;
$$;
revoke all on function public.messages_blocage() from public, anon, authenticated;

create trigger messages_blocage
  before insert on public.messages
  for each row execute function public.messages_blocage();

-- ─── Réservations et conversations : pas de nouvelle demande ni d'échange ─
create or replace function public.reservations_blocage()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.bloque_entre(new.client_id, (select profil_id from public.prestataires where id = new.prestataire_id)) then
    raise exception 'Ce prestataire n''est pas joignable' using errcode = 'P0001', hint = 'bloque';
  end if;
  return new;
end;
$$;
revoke all on function public.reservations_blocage() from public, anon, authenticated;

create trigger reservations_blocage
  before insert on public.reservations
  for each row execute function public.reservations_blocage();

create or replace function public.conversations_blocage()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.bloque_entre(new.client_id, (select profil_id from public.prestataires where id = new.prestataire_id)) then
    raise exception 'Ce prestataire n''est pas joignable' using errcode = 'P0001', hint = 'bloque';
  end if;
  return new;
end;
$$;
revoke all on function public.conversations_blocage() from public, anon, authenticated;

create trigger conversations_blocage
  before insert on public.conversations
  for each row execute function public.conversations_blocage();

-- ─── Ses blocages, avec le nom sous lequel on connaît la personne ───────
create or replace function public.mes_blocages()
returns table (personne uuid, nom text, bloque_le timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select b.bloque_id,
         coalesce((select pr.nom_entreprise from public.prestataires pr where pr.profil_id = b.bloque_id limit 1),
                  public.nom_client(b.bloque_id)),
         b.created_at
    from public.blocages b
   where b.bloqueur_id = auth.uid()
   order by b.created_at desc;
$$;
revoke all on function public.mes_blocages() from public, anon;
grant execute on function public.mes_blocages() to authenticated;
