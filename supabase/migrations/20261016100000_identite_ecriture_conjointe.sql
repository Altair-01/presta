-- Audit de préproduction du 16/10/2026 (ANO-048) : l'anonymisation d'un compte écrit en une fois
-- prénom et nom vides ET nom complet « Compte supprimé ». Le déclencheur d'identité donnait la
-- priorité au prénom et au nom : il recomposait un nom complet vide, et le compte supprimé
-- apparaissait sans nom au lieu de « Compte supprimé ».
-- Règle désormais : ce qui est écrit explicitement l'emporte.
--   - nom complet seul modifié          → prénom et nom en sont tirés (anciennes applis) ;
--   - prénom ou nom seuls modifiés      → le nom complet suit ;
--   - les deux modifiés dans la même écriture → chacun garde ce qui a été écrit.
create or replace function public.profils_identite()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  parties_changees boolean;
  complet_change boolean;
begin
  new.prenom := nullif(btrim(new.prenom), '');
  new.nom := nullif(btrim(new.nom), '');
  new.nom_affichage := nullif(btrim(new.nom_affichage), '');
  new.bio := nullif(btrim(new.bio), '');
  new.ville := nullif(btrim(new.ville), '');

  if tg_op = 'UPDATE' then
    parties_changees := new.prenom is distinct from old.prenom or new.nom is distinct from old.nom;
    complet_change := new.nom_complet is distinct from old.nom_complet;
    if parties_changees and not complet_change then
      new.nom_complet := nullif(left(btrim(concat_ws(' ', new.prenom, new.nom)), 120), '');
    elsif complet_change and not parties_changees and new.nom_complet is not null then
      new.prenom := nullif(split_part(btrim(new.nom_complet), ' ', 1), '');
      new.nom := nullif(btrim(substr(btrim(new.nom_complet), char_length(split_part(btrim(new.nom_complet), ' ', 1)) + 1)), '');
    end if;
  elsif new.prenom is null and new.nom_complet is not null then
    new.prenom := nullif(split_part(btrim(new.nom_complet), ' ', 1), '');
    new.nom := nullif(btrim(substr(btrim(new.nom_complet), char_length(split_part(btrim(new.nom_complet), ' ', 1)) + 1)), '');
  end if;

  if not public.photo_de_son_profil(new.avatar_url, new.id) then
    raise exception 'Photo de profil invalide' using errcode = 'P0001', hint = 'photo_invalide';
  end if;
  if not public.photo_de_son_profil(new.banniere_url, new.id) then
    raise exception 'Bannière invalide' using errcode = 'P0001', hint = 'photo_invalide';
  end if;
  return new;
end;
$$;
revoke all on function public.profils_identite() from public, anon, authenticated;

-- Index des clés étrangères sur les tables qui grandissent (audit de préproduction, ANO-049) :
-- sans eux, supprimer ou anonymiser un compte parcourt ces tables en entier, et « mes demandes »
-- aussi. Petites tables aujourd'hui : création rapide, sans verrou prolongé.
create index if not exists envois_push_destinataire_idx on public.envois_push (destinataire_id);
create index if not exists envois_email_destinataire_idx on public.envois_email (destinataire_id);
create index if not exists envois_email_reservation_idx on public.envois_email (reservation_id);
create index if not exists erreurs_applicatives_profil_idx on public.erreurs_applicatives (profil_id);
create index if not exists demandes_donnees_profil_idx on public.demandes_donnees (profil_id);

-- Remontée d'erreurs : plafond séparé pour les visiteurs non connectés (audit du 16/10, SEC-04).
create or replace function public.signaler_erreur(source text, message text, pile text default null,
                                                  adresse text default null, plateforme text default null,
                                                  version text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  m text := nullif(btrim(public.texte_erreur_masque(message, 500)), '');
  p text := nullif(public.texte_erreur_masque(pile, 4000), '');
  -- L'adresse sans paramètres ni fragment, les identifiants réduits à leur modèle.
  a text := nullif(public.texte_erreur_masque(split_part(split_part(adresse, '?', 1), '#', 1), 300), '');
  e text;
begin
  if signaler_erreur.source not in ('site', 'serveur', 'appli') or m is null then
    return;
  end if;
  -- Même erreur : même source, même message (chiffres neutralisés), même première ligne de pile.
  e := md5(signaler_erreur.source || '|' || regexp_replace(m, '[0-9]+', '#', 'g') || '|'
           || coalesce(regexp_replace(split_part(p, E'\n', 2), ':[0-9]+:[0-9]+', '', 'g'), ''));
  if (select count(*) from public.erreurs_applicatives where empreinte = e and cree_le > now() - interval '10 minutes') >= 20
     or (select count(*) from public.erreurs_applicatives where cree_le > now() - interval '1 hour') >= 300
     -- Visiteurs non connectés : leur propre plafond, pour qu'une rafale anonyme ne remplisse pas
     -- tout le quota et ne masque pas les erreurs des personnes connectées (SEC-04).
     or (auth.uid() is null
         and (select count(*) from public.erreurs_applicatives where profil_id is null and cree_le > now() - interval '1 hour') >= 100) then
    return;
  end if;
  insert into public.erreurs_applicatives (source, plateforme, version, message, pile, adresse, empreinte, profil_id)
  values (signaler_erreur.source, left(signaler_erreur.plateforme, 20), left(signaler_erreur.version, 40), m, p, a, e, auth.uid());
end;
$$;
revoke all on function public.signaler_erreur(text, text, text, text, text, text) from public;
grant execute on function public.signaler_erreur(text, text, text, text, text, text) to anon, authenticated;
