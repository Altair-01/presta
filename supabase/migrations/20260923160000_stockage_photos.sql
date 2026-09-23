-- Stockage des photos de fiches prestataires.
--
-- Chaque prestataire écrit dans un dossier portant son identifiant de profil :
-- `fiches/<profil_id>/<fichier>`. C'est le nom du dossier qui porte
-- l'autorisation — un prestataire ne peut ni écrire ni effacer chez un autre.
-- La lecture est publique : ces photos s'affichent dans le catalogue, que l'on
-- ait un compte ou non.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'fiches',
  'fiches',
  true,
  5242880, -- 5 Mo par fichier
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "fiches_lecture_publique" on storage.objects;
drop policy if exists "fiches_ecriture_proprietaire" on storage.objects;
drop policy if exists "fiches_remplacement_proprietaire" on storage.objects;
drop policy if exists "fiches_suppression_proprietaire" on storage.objects;

create policy "fiches_lecture_publique"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'fiches');

create policy "fiches_ecriture_proprietaire"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'fiches'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "fiches_remplacement_proprietaire"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'fiches'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'fiches'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "fiches_suppression_proprietaire"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'fiches'
    and (storage.foldername(name))[1] = auth.uid()::text
  );
