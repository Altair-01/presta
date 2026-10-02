-- Stockage : le ménage des pièces non publiées, un plafond de dépôts par
-- compte, et des noms de fichiers bornés (audit du 01/10/2026, téléversements).
--
-- ANO-019 — Le site et l'appli déposent la pièce, puis publient le message
-- (ou la réponse au litige) ; si la publication échoue, ils retirent la pièce.
-- Aucune règle n'autorisait ce retrait : la pièce restait en ligne, sans
-- message, visible dans le dossier de la conversation par l'autre partie
-- — y compris quand l'envoi était refusé parce que cette personne avait
-- bloqué l'auteur. L'auteur peut désormais retirer sa pièce tant qu'aucun
-- message ne la publie ; une pièce publiée reste intouchable.
--
-- ANO-020 — Rien ne bornait le volume déposé par un compte : quarante envois
-- de 25 Mo suffisent à remplir l'offre gratuite de Supabase (1 Go) et à
-- bloquer les dépôts de tout le monde. Plafond glissant par compte, tous
-- stockages confondus : 300 fichiers et 750 Mo sur 24 heures — très au-dessus
-- d'un usage normal. Au-delà, le dépôt est refusé comme un dépôt non autorisé.
--
-- Un nom de plus de 300 caractères faisait échouer le stockage lui-même
-- (erreur 500) ; il est refusé avant. Les noms produits par le site et
-- l'appli font moins de 80 caractères.

create or replace function public.piece_publiee(bucket text, chemin text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select case bucket
    when 'messages' then exists (select 1 from public.messages where media_chemin = chemin)
    when 'litiges' then exists (select 1 from public.litige_messages where piece_chemin = chemin)
    else true
  end;
$$;
revoke all on function public.piece_publiee(text, text) from public, anon;
grant execute on function public.piece_publiee(text, text) to authenticated;

create index if not exists messages_media_idx on public.messages (media_chemin) where media_chemin is not null;

create policy messages_media_retrait_non_publiee on storage.objects
  for delete to authenticated
  using (bucket_id = 'messages' and owner = auth.uid() and not public.piece_publiee(bucket_id, name));

create policy litiges_retrait_non_publiee on storage.objects
  for delete to authenticated
  using (bucket_id = 'litiges' and owner = auth.uid() and not public.piece_publiee(bucket_id, name));

create or replace function public.depot_dans_le_quota()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select count(*) < 300 and coalesce(sum((metadata ->> 'size')::bigint), 0) < 750 * 1024 * 1024
  from storage.objects
  where owner = auth.uid() and created_at > now() - interval '24 hours';
$$;
revoke all on function public.depot_dans_le_quota() from public, anon;
grant execute on function public.depot_dans_le_quota() to authenticated;

create policy depot_borne on storage.objects
  as restrictive
  for insert to authenticated
  with check (length(name) <= 300 and public.depot_dans_le_quota());
