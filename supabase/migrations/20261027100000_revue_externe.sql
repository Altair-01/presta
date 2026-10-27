-- Revue de code externe du 27/10/2026 (constats PK-03 à PK-06 et PK-08).
--
-- 1. Débit des messages : le compte et l'insertion sont sérialisés par auteur (PK-06).
-- 2. Pièces jointes : pas de dépôt dans le dossier d'une conversation bloquée (PK-05) ; les pièces
--    jamais publiées dans un message rejoignent la file d'effacement après 24 h.
-- 3. Quota de dépôt : le fichier en cours compte, au plus grand format admis (PK-04).
-- 4. File d'effacement vidée toutes les heures par la fonction `purger-fichiers`, sans attendre
--    une décision de l'équipe (PK-03) ; chaque purge est journalisée, et une file qui ne se vide
--    pas déclenche une alerte (PK-08).

-- ─── 1. Débit des messages ────────────────────────────────────────────────────
-- Sans verrou, 40 envois simultanés lisaient tous le même compte et passaient. Le verrou est
-- transactionnel, par auteur : il ne retient que les messages d'une même personne.
create or replace function public.messages_debit()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or new.auteur_id is distinct from auth.uid() or new.type not in ('texte', 'media') then
    return new;
  end if;
  perform pg_advisory_xact_lock(hashtext('messages_debit'), hashtext(new.auteur_id::text));
  if (select count(*) from public.messages m
       where m.auteur_id = new.auteur_id and m.type in ('texte', 'media')
         and m.created_at > clock_timestamp() - interval '1 minute')
     >= public.parametre_entier('messagerie.messages_par_minute', 30) then
    raise exception 'Trop de messages en peu de temps' using errcode = 'P0001', hint = 'trop_vite';
  end if;
  return new;
end;
$$;
revoke all on function public.messages_debit() from public, anon, authenticated;

-- ─── 2. Pièces jointes ────────────────────────────────────────────────────────
/** Dépôt dans `messages/<conversation ou réservation>/…` : participant, et aucun blocage entre les deux. */
create or replace function public.depot_message_permis(chemin text)
returns boolean
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  dossier uuid;
  parties record;
begin
  if not public.est_participant_du_chemin(chemin) then
    return false;
  end if;
  dossier := (storage.foldername(chemin))[1]::uuid;
  select c.client_id, p.profil_id as prestataire into parties
    from public.conversations c join public.prestataires p on p.id = c.prestataire_id
   where c.id = dossier;
  if not found then
    select r.client_id, p.profil_id as prestataire into parties
      from public.reservations r join public.prestataires p on p.id = r.prestataire_id
     where r.id = dossier;
  end if;
  return not public.bloque_entre(parties.client_id, parties.prestataire);
end;
$$;
revoke all on function public.depot_message_permis(text) from public, anon;
grant execute on function public.depot_message_permis(text) to authenticated;

drop policy if exists "messages_media_envoi_participants" on storage.objects;
create policy "messages_media_envoi_participants"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'messages'
    and owner = auth.uid()
    and public.depot_message_permis(name)
  );

-- ─── 3. Quota de dépôt ────────────────────────────────────────────────────────
-- La règle est évaluée avant que la taille du nouveau fichier soit connue : on garde la place du
-- plus grand fichier admis (25 Mo, messages et litiges). Des dépôts simultanés peuvent encore
-- dépasser d'autant le plafond, borné par le débit d'envoi : c'est une limite contre l'abus, pas
-- une facturation.
create or replace function public.depot_dans_le_quota()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select count(*) < 300 and coalesce(sum((metadata ->> 'size')::bigint), 0) + 25 * 1024 * 1024 <= 750 * 1024 * 1024
  from storage.objects
  where owner = auth.uid() and created_at > now() - interval '24 hours';
$$;

-- ─── 4. File d'effacement ─────────────────────────────────────────────────────
alter table public.fichiers_a_effacer drop constraint if exists fichiers_a_effacer_bucket_check;
alter table public.fichiers_a_effacer add constraint fichiers_a_effacer_bucket_check
  check (bucket in ('verifications', 'litiges', 'messages'));
alter table public.fichiers_a_effacer add column if not exists essais integer not null default 0;

/** Pièces déposées il y a plus de 24 h et jamais publiées (message ou litige) : à effacer. */
create or replace function public.reperer_pieces_orphelines(
  -- Seulement ce qui a été déposé depuis cette migration : une pièce plus ancienne n'est pas
  -- effacée sur la foi d'un chemin qu'une build d'alors aurait pu écrire autrement.
  deposees_depuis timestamptz default timestamptz '2026-10-27 00:00:00+00'
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  n integer;
begin
  insert into public.fichiers_a_effacer (bucket, chemin)
  select o.bucket_id, o.name
    from storage.objects o
   where o.bucket_id in ('messages', 'litiges')
     and o.created_at < now() - interval '24 hours'
     and o.created_at >= deposees_depuis
     and char_length(o.name) <= 400
     and not public.piece_publiee(o.bucket_id, o.name)
  on conflict (bucket, chemin) do nothing;
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.reperer_pieces_orphelines(timestamptz) from public, anon, authenticated;

-- Jeton de la tâche : tiré au hasard ici, gardé dans Vault, jamais dans le dépôt. La fonction
-- `purger-fichiers` le fait vérifier par la base (elle ne le connaît pas).
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'purge_fichiers_jeton') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'purge_fichiers_jeton',
      'Jeton de la tâche purge-fichiers (fonction purger-fichiers)');
  end if;
end;
$$;

create or replace function public.jeton_purge_valide(jeton text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(length(jeton) = 64 and jeton = (select decrypted_secret from vault.decrypted_secrets
                                                     where name = 'purge_fichiers_jeton' limit 1), false);
$$;
revoke all on function public.jeton_purge_valide(text) from public, anon, authenticated;
grant execute on function public.jeton_purge_valide(text) to service_role;

/**
 * Une purge, au journal : qui (null pour la tâche), combien, et ce qui a échoué
 * (`echecs` : [{ "bucket": …, "erreur": … }], sans chemin ni contenu).
 */
create or replace function public.consigner_purge_fichiers(acteur uuid, effaces integer, restants integer, echecs jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if jsonb_array_length(coalesce(echecs, '[]')) > 0 then
    update public.fichiers_a_effacer f set essais = f.essais + 1
     where f.bucket in (select e ->> 'bucket' from jsonb_array_elements(echecs) e);
  end if;
  perform public.journaliser('fichiers.purger', 'stockage', null, null,
    jsonb_build_object('effaces', effaces, 'restants', restants, 'echecs', coalesce(echecs, '[]')),
    case when acteur is null then 'Tâche planifiée' end,
    case when jsonb_array_length(coalesce(echecs, '[]')) > 0 then 'echec' else 'succes' end,
    acteur);
end;
$$;
revoke all on function public.consigner_purge_fichiers(uuid, integer, integer, jsonb) from public, anon, authenticated;
grant execute on function public.consigner_purge_fichiers(uuid, integer, integer, jsonb) to service_role;

-- Tâche horaire : repère les orphelines, appelle la fonction si la file n'est pas vide, et alerte
-- si un fichier y attend depuis plus de 48 h (fonction absente, adresse non réglée, stockage en
-- panne). L'adresse du projet est dans Vault (`url_projet`) ; sans elle (base locale), rien ne part.
create or replace function public.lancer_purge_fichiers()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  adresse text;
  jeton text;
  plus_ancien timestamptz;
begin
  perform public.reperer_pieces_orphelines();
  select min(depuis) into plus_ancien from public.fichiers_a_effacer;
  if plus_ancien is null then
    return;
  end if;
  if plus_ancien < now() - interval '48 hours' then
    perform public.alerter('stockage', 'file_effacement', 'Fichiers en attente d''effacement',
      (select count(*) from public.fichiers_a_effacer) || ' fichiers attendent leur effacement du stockage, le plus ancien depuis le '
        || to_char(plus_ancien, 'DD/MM/YYYY HH24:MI') || '. Vérifiez la fonction purger-fichiers et le secret url_projet.');
  end if;
  select decrypted_secret into adresse from vault.decrypted_secrets where name = 'url_projet' limit 1;
  select decrypted_secret into jeton from vault.decrypted_secrets where name = 'purge_fichiers_jeton' limit 1;
  if adresse is null or jeton is null then
    return;
  end if;
  perform net.http_post(
    url := rtrim(adresse, '/') || '/functions/v1/purger-fichiers',
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-jeton-purge', jeton),
    timeout_milliseconds := 30000
  );
end;
$$;
revoke all on function public.lancer_purge_fichiers() from public, anon, authenticated;

alter table public.alertes_supervision drop constraint if exists alertes_supervision_type_check;
alter table public.alertes_supervision add constraint alertes_supervision_type_check
  check (type in ('pic_erreurs', 'erreur_nouvelle', 'refus_permissions', 'equipe', 'authentification', 'tache', 'stockage'));

select cron.unschedule('purge-fichiers') where exists (select 1 from cron.job where jobname = 'purge-fichiers');
select cron.schedule('purge-fichiers', '25 * * * *', 'select public.lancer_purge_fichiers()');
