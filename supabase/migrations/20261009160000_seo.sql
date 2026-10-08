-- Référencement (08/10/2026) : adresses lisibles et lectures des pages publiques.
--
-- 1. `categories.slug` : l'adresse française d'une famille ou d'un métier
--    (/services/photographe). Choisie à la main pour le catalogue actuel, tirée
--    du libellé pour un métier ajouté ensuite ; stable (un libellé corrigé ne
--    change pas l'adresse).
-- 2. `prestataires.slug` : l'adresse d'une fiche (/prestataires/salon-jeri-dakar),
--    posée par le serveur seul, à partir du nom et de la région. Si l'un des
--    deux change, la fiche prend une nouvelle adresse et garde les anciennes
--    (`slugs_prestataires`) : un lien déjà partagé mène toujours à elle, et
--    aucune adresse ne passe jamais à une autre fiche.
-- 3. `rechercher_prestataires` rend le slug (les cartes y mènent sans détour) et
--    filtre par métier ou famille (`categorie`), pour les pages de service.
-- 4. `seo_fiches()` : les fiches publiques (mêmes critères que la recherche),
--    réduites à ce qu'il faut pour le plan du site et les seuils d'indexation.

-- ─── Slugs ──────────────────────────────────────────────────────────────
create or replace function public.slugifier(t text)
returns text
language sql
immutable
parallel safe
set search_path = public
as $$
  select left(trim(both '-' from regexp_replace(public.sans_accent(coalesce(t, '')), '[^a-z0-9]+', '-', 'g')), 80);
$$;

-- ─── Catalogue ──────────────────────────────────────────────────────────
alter table public.categories add column if not exists slug text;

update public.categories c set slug = v.slug
  from (values
    ('evenementiel', 'evenementiel-mariage'), ('image', 'photo-video'), ('beaute', 'beaute-bien-etre'),
    ('mode', 'mode-couture'), ('maison', 'maison-depannage'), ('domicile', 'services-a-domicile'),
    ('auto', 'auto-transport'), ('pro', 'cours-services-pros'),
    ('deco', 'decorateur'), ('mariage', 'wedding-planner'), ('traiteur', 'traiteur'), ('patissier', 'patissier'),
    ('fleuriste', 'fleuriste'), ('salle', 'location-de-salle'), ('dj', 'dj'), ('animateur', 'animateur'),
    ('musicien', 'musicien'), ('sonorisation', 'sonorisation'), ('materiel', 'location-de-materiel'),
    ('hotesses', 'hotesses'), ('photo', 'photographe'), ('videaste', 'videaste'), ('drone', 'pilote-de-drone'),
    ('studio', 'studio-photo'), ('contenu', 'createur-de-contenu'), ('cm', 'community-manager'),
    ('graphiste', 'graphiste'), ('monteur', 'monteur-video'), ('makeup', 'maquilleuse'), ('coiffeuse', 'coiffeuse'),
    ('tresseuse', 'tresseuse'), ('barbier', 'barbier'), ('ongles', 'prothesiste-ongulaire'),
    ('esthetique', 'estheticienne'), ('cils', 'cils-sourcils'), ('massage', 'massage'), ('spa', 'spa-a-domicile'),
    ('coach_sport', 'coach-sportif'), ('coach_bienetre', 'coach-bien-etre'), ('styliste', 'styliste'),
    ('couturier', 'couturier'), ('tailleur', 'tailleur'), ('retoucheuse', 'retouches'), ('brodeur', 'brodeur'),
    ('accessoires', 'createur-accessoires'), ('electricien', 'electricien'), ('plombier', 'plombier'),
    ('macon', 'macon'), ('peintre', 'peintre-en-batiment'), ('carreleur', 'carreleur'), ('menuisier', 'menuisier'),
    ('soudeur', 'soudeur'), ('climaticien', 'climaticien'), ('serrurier', 'serrurier'), ('platrier', 'platrier'),
    ('etancheiste', 'etancheiste'), ('solaire', 'installateur-solaire'), ('menage', 'menage'),
    ('nettoyage_event', 'nettoyage-apres-evenement'), ('repassage', 'repassage'), ('babysitter', 'baby-sitter'),
    ('aide_seniors', 'aide-aux-personnes-agees'), ('cuisinier', 'cuisinier-a-domicile'), ('jardinier', 'jardinier'),
    ('deratisation', 'deratisation'), ('demenageur', 'demenageur'), ('coursier', 'coursier'),
    ('mecanicien', 'mecanicien'), ('carrossier', 'carrossier'), ('lavage_auto', 'lavage-auto'),
    ('chauffeur', 'chauffeur-prive'), ('location_voiture', 'location-de-voiture'),
    ('transport_march', 'transport-de-marchandises'), ('cours_particuliers', 'cours-particuliers'),
    ('prof_langues', 'professeur-de-langues'), ('formateur', 'formateur'), ('dev_web', 'developpeur-web'),
    ('traducteur', 'traducteur'), ('comptable', 'comptable'), ('assistant_admin', 'assistant-administratif')
  ) as v(key, slug)
 where c.key = v.key and c.slug is null;

-- Ce qui n'est pas dans la liste (catalogue enrichi ailleurs) : le libellé.
update public.categories set slug = public.slugifier(label) where slug is null or slug = '';
-- Deux libellés identiques : le second prend sa clé en suffixe.
update public.categories c set slug = c.slug || '-' || public.slugifier(c.key)
 where exists (select 1 from public.categories d where d.slug = c.slug and d.id < c.id);

alter table public.categories
  alter column slug set not null,
  add constraint categories_slug_format check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 80),
  add constraint categories_slug_unique unique (slug);

create or replace function public.categories_slug()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  base text;
  n integer := 1;
begin
  if tg_op = 'UPDATE' then
    -- Une adresse publiée ne change pas : le libellé peut être corrigé, pas le slug.
    new.slug := old.slug;
    return new;
  end if;
  base := coalesce(nullif(public.slugifier(coalesce(nullif(new.slug, ''), new.label)), ''), public.slugifier(new.key));
  new.slug := base;
  while exists (select 1 from public.categories where slug = new.slug) loop
    n := n + 1;
    new.slug := base || '-' || n;
  end loop;
  return new;
end;
$$;
drop trigger if exists categories_slug on public.categories;
create trigger categories_slug before insert or update on public.categories
  for each row execute function public.categories_slug();

-- ─── Fiches ─────────────────────────────────────────────────────────────
create table public.slugs_prestataires (
  slug text primary key check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 90),
  prestataire_id uuid not null references public.prestataires (id) on delete cascade,
  cree_le timestamptz not null default now()
);
create index slugs_prestataires_fiche_idx on public.slugs_prestataires (prestataire_id);
alter table public.slugs_prestataires enable row level security;
revoke all on public.slugs_prestataires from anon, authenticated;
-- Lecture seule, et seulement pour une fiche que la personne voit déjà : une
-- adresse ne révèle pas l'existence d'une fiche non publiée.
grant select on public.slugs_prestataires to anon, authenticated;
create policy slugs_prestataires_lecture on public.slugs_prestataires for select to anon, authenticated
  using (exists (select 1 from public.prestataires p where p.id = prestataire_id));

alter table public.prestataires add column if not exists slug text;

/** Un slug libre pour cette fiche (déjà à elle, ou jamais pris par une autre). */
create or replace function public.slug_fiche_libre(fiche uuid, nom text, region text)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  -- Le nom, puis la région s'il ne la contient pas déjà (« energie-kaolack », pas « energie-kaolack-kaolack »).
  base text := nullif(public.slugifier(
    case when public.slugifier(nom) ~ ('(^|-)' || public.slugifier(region) || '(-|$)') then nom
         else concat_ws(' ', nom, region) end), '');
  candidat text;
  n integer := 1;
begin
  base := left(coalesce(base, 'prestataire'), 80);
  candidat := base;
  while exists (select 1 from public.slugs_prestataires s where s.slug = candidat and s.prestataire_id <> fiche) loop
    n := n + 1;
    candidat := base || '-' || n;
  end loop;
  return candidat;
end;
$$;
revoke all on function public.slug_fiche_libre(uuid, text, text) from public, anon, authenticated;

-- Remplissage des fiches existantes (avant le déclencheur).
do $$
declare
  f record;
  s text;
begin
  for f in select id, nom_entreprise, region from public.prestataires order by created_at, id loop
    s := public.slug_fiche_libre(f.id, f.nom_entreprise, f.region);
    insert into public.slugs_prestataires (slug, prestataire_id) values (s, f.id) on conflict (slug) do nothing;
    update public.prestataires set slug = s where id = f.id;
  end loop;
end;
$$;

-- Valeur par défaut jamais conservée (le déclencheur la remplace) : les clients
-- n'ont pas à fournir le slug, et les builds déjà distribuées continuent d'insérer.
alter table public.prestataires
  alter column slug set not null,
  alter column slug set default '',
  add constraint prestataires_slug_unique unique (slug);

/**
 * Le slug est décidé par le serveur : ignoré à l'insertion comme à la mise à
 * jour ; recalculé si le nom ou la région change, l'ancien restant valable.
 */
create or replace function public.prestataires_slug()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE'
     and new.nom_entreprise is not distinct from old.nom_entreprise
     and new.region is not distinct from old.region then
    new.slug := old.slug;
    return new;
  end if;
  new.slug := public.slug_fiche_libre(new.id, new.nom_entreprise, new.region);
  return new;
end;
$$;
revoke all on function public.prestataires_slug() from public, anon, authenticated;
drop trigger if exists prestataires_slug on public.prestataires;
create trigger prestataires_slug before insert or update on public.prestataires
  for each row execute function public.prestataires_slug();

-- La fiche existe dès « after » : l'adresse rejoint alors le registre.
create or replace function public.prestataires_slug_registre()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and new.slug is not distinct from old.slug then
    return null;
  end if;
  insert into public.slugs_prestataires (slug, prestataire_id) values (new.slug, new.id)
    on conflict (slug) do nothing;
  return null;
end;
$$;
revoke all on function public.prestataires_slug_registre() from public, anon, authenticated;
drop trigger if exists prestataires_slug_registre on public.prestataires;
-- « update of slug » ne suffirait pas : le slug change par le déclencheur, pas par la requête.
create trigger prestataires_slug_registre after insert or update on public.prestataires
  for each row execute function public.prestataires_slug_registre();

-- ─── Recherche : slug rendu, filtre par métier ou famille ─────────────────
drop function if exists public.rechercher_prestataires(text, text, text, date, integer, numeric, boolean, integer, boolean);
create function public.rechercher_prestataires(
  terme text default null, zone text default null, region text default null, jour date default null,
  budget_max integer default null, note_min numeric default null, dispo_seulement boolean default false,
  limite integer default 20, urgence boolean default false, categorie uuid default null
)
returns table (id uuid, nom_entreprise text, quartier text, ville text, a_partir_de_fcfa integer, metier text,
               note_moyenne numeric, nb_avis bigint, etat_jour text, photo text, region text, slug text)
language sql
stable
security definer
set search_path = public
as $$
  with criteres as (
    select nullif(replace(replace(replace(public.sans_accent(trim(rechercher_prestataires.terme)), '\', '\\'), '%', '\%'), '_', '\_'), '') as t,
           nullif(replace(replace(replace(public.sans_accent(trim(rechercher_prestataires.zone)),  '\', '\\'), '%', '\%'), '_', '\_'), '') as z
  ),
  candidats as (
    select p.id, p.nom_entreprise, p.quartier, p.ville, p.a_partir_de_fcfa, p.verifie_at,
           p.photos[1] as photo, p.region, m.label as metier, p.slug,
           s.note_moyenne::numeric as note_moyenne, coalesce(s.nb_avis, 0)::bigint as nb_avis
    from public.prestataires p
    join public.profils titulaire on titulaire.id = p.profil_id and titulaire.statut_compte = 'actif'
    join public.categories m on m.id = p.category_id and m.actif
    left join public.categories fam on fam.id = m.parent_id
    left join public.regions rg on rg.code = p.region
    left join public.prestataires_stats s on s.prestataire_id = p.id
    cross join criteres c
    where p.verifie
      and coalesce(fam.actif, true)
      and coalesce(rg.actif, true)
      and (rechercher_prestataires.region is null or p.region = rechercher_prestataires.region)
      and (rechercher_prestataires.categorie is null
           or m.id = rechercher_prestataires.categorie or m.parent_id = rechercher_prestataires.categorie)
      and (c.t is null or p.recherche_texte like '%' || c.t || '%' escape '\')
      and (c.z is null or p.recherche_zone like '%' || c.z || '%' escape '\')
      and (not coalesce(rechercher_prestataires.urgence, false)
           or exists (select 1 from public.prestations pr
                      where pr.prestataire_id = p.id and pr.actif and pr.accepte_urgence))
      and (rechercher_prestataires.budget_max is null
           or (p.a_partir_de_fcfa is not null and p.a_partir_de_fcfa <= rechercher_prestataires.budget_max))
      and (rechercher_prestataires.note_min is null
           or (s.note_moyenne is not null and s.note_moyenne >= rechercher_prestataires.note_min))
    order by s.note_moyenne desc nulls last, coalesce(s.nb_avis, 0) desc, p.verifie_at asc
    limit case when rechercher_prestataires.jour is null
               then least(greatest(coalesce(rechercher_prestataires.limite, 20), 1), 50)
               else 300 end
  ),
  evalues as (
    select k.*,
      case
        when rechercher_prestataires.jour is null then null
        when rechercher_prestataires.jour < current_date then 'passe'
        when not exists (select 1 from public.ouvertures_du_jour(k.id, rechercher_prestataires.jour)) then 'ferme'
        when exists (select 1 from public.saturations_du_jour(k.id, rechercher_prestataires.jour) s
                     where s.debut = 0 and s.fin = 1440) then 'pris'
        else 'libre'
      end as etat_jour
    from candidats k
  )
  select e.id, e.nom_entreprise, e.quartier, e.ville, e.a_partir_de_fcfa, e.metier,
         e.note_moyenne, e.nb_avis, e.etat_jour, e.photo, e.region, e.slug
  from evalues e
  where (not coalesce(rechercher_prestataires.dispo_seulement, false) or e.etat_jour = 'libre')
  order by (e.etat_jour is null or e.etat_jour = 'libre') desc,
           e.note_moyenne desc nulls last,
           e.nb_avis desc,
           e.verifie_at asc
  limit least(greatest(coalesce(rechercher_prestataires.limite, 20), 1), 50);
$$;
grant execute on function public.rechercher_prestataires(text, text, text, date, integer, numeric, boolean, integer, boolean, uuid)
  to anon, authenticated;

-- ─── Fiches publiques, pour le plan du site et les seuils d'indexation ────
create or replace function public.seo_fiches()
returns table (slug text, metier uuid, famille uuid, region text, maj timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select p.slug, m.id, m.parent_id, p.region, greatest(p.updated_at, p.verifie_at)
    from public.prestataires p
    join public.profils titulaire on titulaire.id = p.profil_id and titulaire.statut_compte = 'actif'
    join public.categories m on m.id = p.category_id and m.actif
    left join public.categories fam on fam.id = m.parent_id
    left join public.regions rg on rg.code = p.region
   where p.verifie and coalesce(fam.actif, true) and coalesce(rg.actif, true)
   order by p.updated_at desc
   limit 5000;
$$;
revoke all on function public.seo_fiches() from public;
grant execute on function public.seo_fiches() to anon, authenticated;
