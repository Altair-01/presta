-- Le dossier prévoit une découverte du catalogue sans compte : le compte n'est
-- exigé qu'au moment de réserver. On ouvre donc la lecture au rôle anon, en
-- gardant l'écriture strictement fermée.
create policy "categories_select_anon"
  on public.categories for select
  to anon
  using (true);

-- Le catalogue ne montre que des profils validés par l'équipe — un prestataire
-- non vérifié reste invisible, sauf pour lui-même.
drop policy if exists "prestataires_select_authenticated" on public.prestataires;

create policy "prestataires_select_verifies"
  on public.prestataires for select
  to authenticated
  using (verifie = true or profil_id = auth.uid() or public.is_admin());

create policy "prestataires_select_anon"
  on public.prestataires for select
  to anon
  using (verifie = true);

-- La disponibilité doit être consultable avant de créer un compte, puisque le
-- filtre par date intervient dès la recherche.
create policy "disponibilites_select_anon"
  on public.disponibilites for select
  to anon
  using (
    exists (
      select 1 from public.prestataires p
      where p.id = prestataire_id and p.verifie = true
    )
  );
