-- Prestations, options et gabarits de métier.
--
-- Jusqu'ici un prestataire était un métier et un prix : impossible de proposer
-- une coupe à 5 000 FCFA et des tresses à 25 000, de dire qu'un shooting dure
-- deux heures, ou de vendre un album en option. Tout ce qui suit dans la
-- refonte s'accroche à l'entité qui manquait : la prestation.
--
-- Voir docs/architecture-produit.md, sections 4 et 5.
--
-- La migration est additive : rien n'est retiré, et `prestataires.a_partir_de_fcfa`
-- reste tenu à jour depuis les prestations. Les builds déjà installées, qui ne
-- connaissent que ce champ, continuent de fonctionner.

-- ---------------------------------------------------------------------------
-- Gabarit de métier : ce qu'une prestation de ce métier est par défaut.
-- Le prestataire part de là et ajuste ; il ne choisit jamais parmi des modèles
-- abstraits.
-- ---------------------------------------------------------------------------
alter table public.categories
  add column if not exists gabarit jsonb not null default '{}'::jsonb;

comment on column public.categories.gabarit is
  'Valeurs par défaut d''une prestation de ce métier : mécanique, forme du temps, règle de prix, questions posées au client, options courantes.';

-- ---------------------------------------------------------------------------
-- Prestations
-- ---------------------------------------------------------------------------
create table if not exists public.prestations (
  id uuid primary key default gen_random_uuid(),
  prestataire_id uuid not null references public.prestataires (id) on delete cascade,
  titre text not null,
  description text,

  -- Qui fixe le prix et la date.
  mecanique text not null default 'demande'
    check (mecanique in ('instantanee', 'demande', 'devis')),
  -- La forme du temps.
  forme text not null default 'journee'
    check (forme in ('creneau', 'journee', 'recurrence', 'urgence', 'delai')),
  accepte_urgence boolean not null default false,

  regle_prix text not null default 'fixe'
    check (regle_prix in ('fixe', 'unite', 'heure', 'fourchette', 'devis')),
  prix_fcfa integer check (prix_fcfa is null or prix_fcfa between 0 and 100000000),
  prix_max_fcfa integer check (prix_max_fcfa is null or prix_max_fcfa between 0 and 100000000),
  unite text,
  duree_minutes integer check (duree_minutes is null or duree_minutes between 5 and 43200),

  -- Les questions posées au client, reprises du gabarit puis ajustées.
  champs jsonb not null default '[]'::jsonb,

  actif boolean not null default true,
  ordre smallint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint prestations_titre check (char_length(btrim(titre)) between 2 and 80),
  constraint prestations_description check (description is null or char_length(description) <= 1000),
  constraint prestations_unite check (unite is null or char_length(unite) between 1 and 30),
  constraint prestations_champs check (
    jsonb_typeof(champs) = 'array' and jsonb_array_length(champs) <= 20
  ),
  -- Chaque règle de prix a ses exigences. « Sur devis » peut porter un prix
  -- indicatif : c'est la différence entre « sur devis » et « sur devis, dès ».
  constraint prestations_prix_coherent check (
    case regle_prix
      when 'devis' then prix_max_fcfa is null
      when 'fourchette' then prix_fcfa is not null and prix_max_fcfa is not null and prix_max_fcfa >= prix_fcfa
      when 'unite' then prix_fcfa is not null and unite is not null and prix_max_fcfa is null
      else prix_fcfa is not null and prix_max_fcfa is null
    end
  ),
  -- Un créneau sans durée ne peut pas se placer dans un calendrier.
  constraint prestations_duree_creneau check (forme <> 'creneau' or duree_minutes is not null)
);

create index if not exists prestations_prestataire_idx on public.prestations (prestataire_id, ordre);

drop trigger if exists prestations_set_updated_at on public.prestations;
create trigger prestations_set_updated_at
  before update on public.prestations
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Options : un supplément, avec son prix et le temps qu'il ajoute.
-- ---------------------------------------------------------------------------
create table if not exists public.prestation_options (
  id uuid primary key default gen_random_uuid(),
  prestation_id uuid not null references public.prestations (id) on delete cascade,
  libelle text not null,
  prix_fcfa integer not null default 0 check (prix_fcfa between 0 and 100000000),
  duree_minutes integer not null default 0 check (duree_minutes between 0 and 1440),
  quantite_max smallint not null default 1 check (quantite_max between 1 and 99),
  actif boolean not null default true,
  ordre smallint not null default 0,
  created_at timestamptz not null default now(),

  constraint prestation_options_libelle check (char_length(btrim(libelle)) between 2 and 60)
);

create index if not exists prestation_options_prestation_idx on public.prestation_options (prestation_id, ordre);

-- ---------------------------------------------------------------------------
-- Plafonds : une fiche lisible, et une table qu'on ne peut pas remplir sans fin.
-- ---------------------------------------------------------------------------
create or replace function public.prestations_limiter()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if (select count(*) from public.prestations where prestataire_id = new.prestataire_id) >= 30 then
    raise exception 'Trente prestations au plus par fiche'
      using errcode = 'P0001', hint = 'trop_de_prestations';
  end if;
  return new;
end;
$$;

drop trigger if exists prestations_limiter on public.prestations;
create trigger prestations_limiter
  before insert on public.prestations
  for each row execute function public.prestations_limiter();

create or replace function public.prestation_options_limiter()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if (select count(*) from public.prestation_options where prestation_id = new.prestation_id) >= 15 then
    raise exception 'Quinze options au plus par prestation'
      using errcode = 'P0001', hint = 'trop_d_options';
  end if;
  return new;
end;
$$;

drop trigger if exists prestation_options_limiter on public.prestation_options;
create trigger prestation_options_limiter
  before insert on public.prestation_options
  for each row execute function public.prestation_options_limiter();

-- ---------------------------------------------------------------------------
-- Compatibilité : le « à partir de » de la fiche suit les prestations.
-- Les cartes, la recherche et les builds déjà installées continuent de le
-- lire ; il devient le plus bas prix affiché parmi les prestations actives.
-- ---------------------------------------------------------------------------
create or replace function public.prestataires_synchroniser_tarif()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  cible uuid := coalesce(new.prestataire_id, old.prestataire_id);
  plus_bas integer;
begin
  select min(prix_fcfa) into plus_bas
    from public.prestations
   where prestataire_id = cible and actif and prix_fcfa is not null;

  -- Sans prestation chiffrée, on ne touche pas au tarif saisi à la main.
  if plus_bas is not null then
    update public.prestataires set a_partir_de_fcfa = plus_bas
     where id = cible and a_partir_de_fcfa is distinct from plus_bas;
  end if;
  return null;
end;
$$;

revoke all on function public.prestataires_synchroniser_tarif() from public, anon, authenticated;

drop trigger if exists prestations_synchroniser_tarif on public.prestations;
create trigger prestations_synchroniser_tarif
  after insert or update of prix_fcfa, actif or delete on public.prestations
  for each row execute function public.prestataires_synchroniser_tarif();

-- ---------------------------------------------------------------------------
-- Droits
-- ---------------------------------------------------------------------------
alter table public.prestations enable row level security;
alter table public.prestation_options enable row level security;

-- Visible de tous si la prestation est active et la fiche vérifiée ; toujours
-- visible de son propriétaire, qui prépare sa fiche avant la vérification.
create policy "prestations_lecture"
  on public.prestations for select
  to anon, authenticated
  using (
    (actif and exists (
      select 1 from public.prestataires p where p.id = prestataire_id and p.verifie))
    or exists (
      select 1 from public.prestataires p where p.id = prestataire_id and p.profil_id = auth.uid())
  );

create policy "prestations_ecriture_proprietaire"
  on public.prestations for all
  to authenticated
  using (exists (
    select 1 from public.prestataires p where p.id = prestataire_id and p.profil_id = auth.uid()))
  with check (exists (
    select 1 from public.prestataires p where p.id = prestataire_id and p.profil_id = auth.uid()));

create policy "prestation_options_lecture"
  on public.prestation_options for select
  to anon, authenticated
  using (exists (
    select 1 from public.prestations s
    join public.prestataires p on p.id = s.prestataire_id
    where s.id = prestation_id
      and ((s.actif and actif and p.verifie) or p.profil_id = auth.uid())
  ));

create policy "prestation_options_ecriture_proprietaire"
  on public.prestation_options for all
  to authenticated
  using (exists (
    select 1 from public.prestations s
    join public.prestataires p on p.id = s.prestataire_id
    where s.id = prestation_id and p.profil_id = auth.uid()))
  with check (exists (
    select 1 from public.prestations s
    join public.prestataires p on p.id = s.prestataire_id
    where s.id = prestation_id and p.profil_id = auth.uid()));

grant select on public.prestations, public.prestation_options to anon;
grant select, insert, update, delete on public.prestations, public.prestation_options to authenticated;
grant select, insert, update, delete on public.prestations, public.prestation_options to service_role;

-- ---------------------------------------------------------------------------
-- Gabarits des soixante-douze métiers.
-- Générés depuis la matrice de docs/architecture-produit.md, section 8.
-- ---------------------------------------------------------------------------
update public.categories c
   set gabarit = v.gabarit
  from (values
  ('deco', '{"mecanique": "devis", "forme": "journee", "regle_prix": "devis", "accepte_urgence": false, "unite": null, "duree_minutes": null, "champs": [{"cle": "type_evenement", "libelle": "Type d''événement", "type": "choix", "requis": true, "choix": ["Mariage", "Baptême", "Anniversaire", "Réception d''entreprise", "Funérailles", "Autre"]}, {"cle": "nb_invites", "libelle": "Nombre d''invités", "type": "nombre", "requis": false}, {"cle": "lieu", "libelle": "Lieu de l''événement", "type": "lieu", "requis": true, "aide": "Quartier, salle ou adresse"}], "options": [{"libelle": "Installation la veille", "prix_fcfa": 25000}]}'::jsonb),
  ('mariage', '{"mecanique": "devis", "forme": "journee", "regle_prix": "devis", "accepte_urgence": false, "unite": null, "duree_minutes": null, "champs": [{"cle": "type_evenement", "libelle": "Type d''événement", "type": "choix", "requis": true, "choix": ["Mariage", "Baptême", "Anniversaire", "Réception d''entreprise", "Funérailles", "Autre"]}, {"cle": "nb_invites", "libelle": "Nombre d''invités", "type": "nombre", "requis": false}, {"cle": "lieu", "libelle": "Lieu de l''événement", "type": "lieu", "requis": true, "aide": "Quartier, salle ou adresse"}, {"cle": "budget", "libelle": "Budget global (FCFA)", "type": "nombre", "requis": false}], "options": []}'::jsonb),
  ('traiteur', '{"mecanique": "devis", "forme": "journee", "regle_prix": "unite", "accepte_urgence": false, "unite": "personne", "duree_minutes": null, "champs": [{"cle": "type_evenement", "libelle": "Type d''événement", "type": "choix", "requis": true, "choix": ["Mariage", "Baptême", "Anniversaire", "Réception d''entreprise", "Funérailles", "Autre"]}, {"cle": "nb_invites", "libelle": "Nombre d''invités", "type": "nombre", "requis": false}, {"cle": "lieu", "libelle": "Lieu de l''événement", "type": "lieu", "requis": true, "aide": "Quartier, salle ou adresse"}, {"cle": "regime", "libelle": "Régimes particuliers", "type": "texte", "requis": false}], "options": [{"libelle": "Personnel de service", "prix_fcfa": 15000}, {"libelle": "Vaisselle", "prix_fcfa": 500}]}'::jsonb),
  ('patissier', '{"mecanique": "demande", "forme": "delai", "regle_prix": "fixe", "accepte_urgence": false, "unite": null, "duree_minutes": null, "champs": [{"cle": "occasion", "libelle": "Occasion", "type": "choix", "requis": true, "choix": ["Mariage", "Baptême", "Anniversaire", "Réception d''entreprise", "Funérailles", "Autre"]}, {"cle": "nb_parts", "libelle": "Nombre de parts", "type": "nombre", "requis": true}, {"cle": "livraison", "libelle": "Livraison", "type": "oui_non", "requis": false, "aide": "Sinon, retrait sur place"}, {"cle": "description", "libelle": "Décor, parfum, inscription", "type": "texte_long", "requis": false}], "options": []}'::jsonb),
  ('fleuriste', '{"mecanique": "demande", "forme": "delai", "regle_prix": "fixe", "accepte_urgence": false, "unite": null, "duree_minutes": null, "champs": [{"cle": "occasion", "libelle": "Occasion", "type": "choix", "requis": true, "choix": ["Mariage", "Baptême", "Anniversaire", "Réception d''entreprise", "Funérailles", "Autre"]}, {"cle": "livraison", "libelle": "Livraison", "type": "oui_non", "requis": false}, {"cle": "description", "libelle": "Ce que vous imaginez", "type": "texte_long", "requis": false}], "options": []}'::jsonb),
  ('salle', '{"mecanique": "demande", "forme": "journee", "regle_prix": "fixe", "accepte_urgence": false, "unite": null, "duree_minutes": null, "champs": [{"cle": "type_evenement", "libelle": "Type d''événement", "type": "choix", "requis": true, "choix": ["Mariage", "Baptême", "Anniversaire", "Réception d''entreprise", "Funérailles", "Autre"]}, {"cle": "nb_invites", "libelle": "Nombre d''invités", "type": "nombre", "requis": false}], "options": []}'::jsonb),
  ('dj', '{"mecanique": "devis", "forme": "journee", "regle_prix": "devis", "accepte_urgence": false, "unite": null, "duree_minutes": null, "champs": [{"cle": "type_evenement", "libelle": "Type d''événement", "type": "choix", "requis": true, "choix": ["Mariage", "Baptême", "Anniversaire", "Réception d''entreprise", "Funérailles", "Autre"]}, {"cle": "nb_invites", "libelle": "Nombre d''invités", "type": "nombre", "requis": false}, {"cle": "lieu", "libelle": "Lieu de l''événement", "type": "lieu", "requis": true, "aide": "Quartier, salle ou adresse"}, {"cle": "duree_heures", "libelle": "Durée (heures)", "type": "nombre", "requis": false}], "options": []}'::jsonb),
  ('animateur', '{"mecanique": "devis", "forme": "journee", "regle_prix": "devis", "accepte_urgence": false, "unite": null, "duree_minutes": null, "champs": [{"cle": "type_evenement", "libelle": "Type d''événement", "type": "choix", "requis": true, "choix": ["Mariage", "Baptême", "Anniversaire", "Réception d''entreprise", "Funérailles", "Autre"]}, {"cle": "nb_invites", "libelle": "Nombre d''invités", "type": "nombre", "requis": false}, {"cle": "lieu", "libelle": "Lieu de l''événement", "type": "lieu", "requis": true, "aide": "Quartier, salle ou adresse"}], "options": []}'::jsonb),
  ('musicien', '{"mecanique": "devis", "forme": "journee", "regle_prix": "devis", "accepte_urgence": false, "unite": null, "duree_minutes": null, "champs": [{"cle": "type_evenement", "libelle": "Type d''événement", "type": "choix", "requis": true, "choix": ["Mariage", "Baptême", "Anniversaire", "Réception d''entreprise", "Funérailles", "Autre"]}, {"cle": "nb_invites", "libelle": "Nombre d''invités", "type": "nombre", "requis": false}, {"cle": "lieu", "libelle": "Lieu de l''événement", "type": "lieu", "requis": true, "aide": "Quartier, salle ou adresse"}], "options": []}'::jsonb),
  ('sonorisation', '{"mecanique": "devis", "forme": "journee", "regle_prix": "devis", "accepte_urgence": false, "unite": null, "duree_minutes": null, "champs": [{"cle": "type_evenement", "libelle": "Type d''événement", "type": "choix", "requis": true, "choix": ["Mariage", "Baptême", "Anniversaire", "Réception d''entreprise", "Funérailles", "Autre"]}, {"cle": "nb_invites", "libelle": "Nombre d''invités", "type": "nombre", "requis": false}, {"cle": "lieu", "libelle": "Lieu de l''événement", "type": "lieu", "requis": true, "aide": "Quartier, salle ou adresse"}], "options": []}'::jsonb),
  ('materiel', '{"mecanique": "demande", "forme": "journee", "regle_prix": "unite", "accepte_urgence": false, "unite": "article", "duree_minutes": null, "champs": [{"cle": "articles", "libelle": "Matériel souhaité", "type": "texte_long", "requis": true}, {"cle": "lieu", "libelle": "Lieu de l''événement", "type": "lieu", "requis": true, "aide": "Quartier, salle ou adresse"}], "options": []}'::jsonb),
  ('hotesses', '{"mecanique": "devis", "forme": "journee", "regle_prix": "heure", "accepte_urgence": false, "unite": null, "duree_minutes": null, "champs": [{"cle": "type_evenement", "libelle": "Type d''événement", "type": "choix", "requis": true, "choix": ["Mariage", "Baptême", "Anniversaire", "Réception d''entreprise", "Funérailles", "Autre"]}, {"cle": "nb_invites", "libelle": "Nombre d''invités", "type": "nombre", "requis": false}, {"cle": "lieu", "libelle": "Lieu de l''événement", "type": "lieu", "requis": true, "aide": "Quartier, salle ou adresse"}, {"cle": "nb_personnes", "libelle": "Nombre d''hôtesses", "type": "nombre", "requis": true}], "options": []}'::jsonb),
  ('photo', '{"mecanique": "devis", "forme": "journee", "regle_prix": "devis", "accepte_urgence": false, "unite": null, "duree_minutes": null, "champs": [{"cle": "type_shooting", "libelle": "Type de séance", "type": "choix", "requis": true, "choix": ["Mariage", "Baptême", "Portrait", "Famille", "Produit", "Événement d''entreprise", "Autre"]}, {"cle": "duree_heures", "libelle": "Durée souhaitée (heures)", "type": "nombre", "requis": false}, {"cle": "lieu", "libelle": "Lieu de l''événement", "type": "lieu", "requis": true, "aide": "Quartier, salle ou adresse"}], "options": [{"libelle": "Album imprimé", "prix_fcfa": 50000}, {"libelle": "Heure supplémentaire", "prix_fcfa": 20000, "quantite_max": 6}]}'::jsonb),
  ('videaste', '{"mecanique": "devis", "forme": "journee", "regle_prix": "devis", "accepte_urgence": false, "unite": null, "duree_minutes": null, "champs": [{"cle": "type_shooting", "libelle": "Type de séance", "type": "choix", "requis": true, "choix": ["Mariage", "Baptême", "Portrait", "Famille", "Produit", "Événement d''entreprise", "Autre"]}, {"cle": "duree_heures", "libelle": "Durée souhaitée (heures)", "type": "nombre", "requis": false}, {"cle": "lieu", "libelle": "Lieu de l''événement", "type": "lieu", "requis": true, "aide": "Quartier, salle ou adresse"}], "options": [{"libelle": "Film court (3 min)", "prix_fcfa": 40000}]}'::jsonb),
  ('drone', '{"mecanique": "devis", "forme": "journee", "regle_prix": "devis", "accepte_urgence": false, "unite": null, "duree_minutes": null, "champs": [{"cle": "type_shooting", "libelle": "Type de séance", "type": "choix", "requis": true, "choix": ["Mariage", "Baptême", "Portrait", "Famille", "Produit", "Événement d''entreprise", "Autre"]}, {"cle": "duree_heures", "libelle": "Durée souhaitée (heures)", "type": "nombre", "requis": false}, {"cle": "lieu", "libelle": "Lieu de l''événement", "type": "lieu", "requis": true, "aide": "Quartier, salle ou adresse"}], "options": []}'::jsonb),
  ('studio', '{"mecanique": "instantanee", "forme": "creneau", "regle_prix": "heure", "accepte_urgence": false, "unite": null, "duree_minutes": 60, "champs": [{"cle": "type_shooting", "libelle": "Type de séance", "type": "choix", "requis": true, "choix": ["Portrait", "Famille", "Produit", "Autre"]}], "options": []}'::jsonb),
  ('contenu', '{"mecanique": "devis", "forme": "delai", "regle_prix": "devis", "accepte_urgence": false, "unite": null, "duree_minutes": null, "champs": [{"cle": "description", "libelle": "Décrivez votre besoin", "type": "texte_long", "requis": true}, {"cle": "echeance", "libelle": "Pour quand ?", "type": "date", "requis": false}], "options": []}'::jsonb),
  ('cm', '{"mecanique": "devis", "forme": "delai", "regle_prix": "devis", "accepte_urgence": false, "unite": null, "duree_minutes": null, "champs": [{"cle": "description", "libelle": "Décrivez votre besoin", "type": "texte_long", "requis": true}, {"cle": "echeance", "libelle": "Pour quand ?", "type": "date", "requis": false}], "options": []}'::jsonb),
  ('graphiste', '{"mecanique": "devis", "forme": "delai", "regle_prix": "devis", "accepte_urgence": false, "unite": null, "duree_minutes": null, "champs": [{"cle": "description", "libelle": "Décrivez votre besoin", "type": "texte_long", "requis": true}, {"cle": "echeance", "libelle": "Pour quand ?", "type": "date", "requis": false}], "options": []}'::jsonb),
  ('monteur', '{"mecanique": "devis", "forme": "delai", "regle_prix": "devis", "accepte_urgence": false, "unite": null, "duree_minutes": null, "champs": [{"cle": "description", "libelle": "Décrivez votre besoin", "type": "texte_long", "requis": true}, {"cle": "echeance", "libelle": "Pour quand ?", "type": "date", "requis": false}], "options": []}'::jsonb),
  ('makeup', '{"mecanique": "demande", "forme": "creneau", "regle_prix": "fixe", "accepte_urgence": false, "unite": null, "duree_minutes": 90, "champs": [{"cle": "occasion", "libelle": "Occasion", "type": "choix", "requis": true, "choix": ["Mariage", "Baptême", "Anniversaire", "Réception d''entreprise", "Funérailles", "Autre"]}, {"cle": "a_domicile", "libelle": "À domicile", "type": "oui_non", "requis": false, "aide": "Sinon, au salon"}], "options": [{"libelle": "Essai préalable", "prix_fcfa": 10000}]}'::jsonb),
  ('coiffeuse', '{"mecanique": "instantanee", "forme": "creneau", "regle_prix": "fixe", "accepte_urgence": false, "unite": null, "duree_minutes": 90, "champs": [{"cle": "a_domicile", "libelle": "À domicile", "type": "oui_non", "requis": false, "aide": "Sinon, au salon"}, {"cle": "longueur", "libelle": "Longueur des cheveux", "type": "choix", "requis": false, "choix": ["Courts", "Mi-longs", "Longs"]}], "options": [{"libelle": "Soin", "prix_fcfa": 5000}]}'::jsonb),
  ('tresseuse', '{"mecanique": "instantanee", "forme": "creneau", "regle_prix": "fixe", "accepte_urgence": false, "unite": null, "duree_minutes": 180, "champs": [{"cle": "a_domicile", "libelle": "À domicile", "type": "oui_non", "requis": false, "aide": "Sinon, au salon"}, {"cle": "modele", "libelle": "Modèle souhaité", "type": "texte", "requis": false}], "options": [{"libelle": "Mèches fournies", "prix_fcfa": 7000}]}'::jsonb),
  ('barbier', '{"mecanique": "instantanee", "forme": "creneau", "regle_prix": "fixe", "accepte_urgence": false, "unite": null, "duree_minutes": 30, "champs": [{"cle": "a_domicile", "libelle": "À domicile", "type": "oui_non", "requis": false, "aide": "Sinon, au salon"}], "options": []}'::jsonb),
  ('ongles', '{"mecanique": "instantanee", "forme": "creneau", "regle_prix": "fixe", "accepte_urgence": false, "unite": null, "duree_minutes": 60, "champs": [{"cle": "a_domicile", "libelle": "À domicile", "type": "oui_non", "requis": false, "aide": "Sinon, au salon"}], "options": []}'::jsonb),
  ('esthetique', '{"mecanique": "instantanee", "forme": "creneau", "regle_prix": "fixe", "accepte_urgence": false, "unite": null, "duree_minutes": 60, "champs": [{"cle": "a_domicile", "libelle": "À domicile", "type": "oui_non", "requis": false, "aide": "Sinon, au salon"}], "options": []}'::jsonb),
  ('cils', '{"mecanique": "instantanee", "forme": "creneau", "regle_prix": "fixe", "accepte_urgence": false, "unite": null, "duree_minutes": 90, "champs": [{"cle": "a_domicile", "libelle": "À domicile", "type": "oui_non", "requis": false, "aide": "Sinon, au salon"}], "options": []}'::jsonb),
  ('massage', '{"mecanique": "instantanee", "forme": "creneau", "regle_prix": "fixe", "accepte_urgence": false, "unite": null, "duree_minutes": 60, "champs": [{"cle": "a_domicile", "libelle": "À domicile", "type": "oui_non", "requis": false, "aide": "Sinon, au salon"}], "options": []}'::jsonb),
  ('spa', '{"mecanique": "instantanee", "forme": "creneau", "regle_prix": "fixe", "accepte_urgence": false, "unite": null, "duree_minutes": 90, "champs": [], "options": []}'::jsonb),
  ('coach_sport', '{"mecanique": "instantanee", "forme": "creneau", "regle_prix": "heure", "accepte_urgence": false, "unite": null, "duree_minutes": 60, "champs": [{"cle": "objectif", "libelle": "Objectif", "type": "texte_long", "requis": false}, {"cle": "format", "libelle": "Format", "type": "choix", "requis": true, "choix": ["À domicile", "En salle", "En ligne"]}], "options": []}'::jsonb),
  ('coach_bienetre', '{"mecanique": "instantanee", "forme": "creneau", "regle_prix": "heure", "accepte_urgence": false, "unite": null, "duree_minutes": 60, "champs": [{"cle": "objectif", "libelle": "Objectif", "type": "texte_long", "requis": false}, {"cle": "format", "libelle": "Format", "type": "choix", "requis": true, "choix": ["Présentiel", "En ligne"]}], "options": []}'::jsonb),
  ('styliste', '{"mecanique": "devis", "forme": "delai", "regle_prix": "devis", "accepte_urgence": false, "unite": null, "duree_minutes": null, "champs": [{"cle": "tenue", "libelle": "Tenue souhaitée", "type": "texte_long", "requis": true}, {"cle": "echeance", "libelle": "Pour quand ?", "type": "date", "requis": true}, {"cle": "photos", "libelle": "Photos", "type": "photos", "requis": false, "aide": "Une photo aide à estimer plus juste"}], "options": []}'::jsonb),
  ('couturier', '{"mecanique": "devis", "forme": "delai", "regle_prix": "devis", "accepte_urgence": false, "unite": null, "duree_minutes": null, "champs": [{"cle": "tenue", "libelle": "Tenue souhaitée", "type": "texte_long", "requis": true}, {"cle": "tissu", "libelle": "Vous fournissez le tissu", "type": "oui_non", "requis": false}, {"cle": "echeance", "libelle": "Pour quand ?", "type": "date", "requis": true}, {"cle": "photos", "libelle": "Photos", "type": "photos", "requis": false, "aide": "Une photo aide à estimer plus juste"}], "options": []}'::jsonb),
  ('tailleur', '{"mecanique": "devis", "forme": "delai", "regle_prix": "devis", "accepte_urgence": false, "unite": null, "duree_minutes": null, "champs": [{"cle": "tenue", "libelle": "Tenue souhaitée", "type": "texte_long", "requis": true}, {"cle": "tissu", "libelle": "Vous fournissez le tissu", "type": "oui_non", "requis": false}, {"cle": "echeance", "libelle": "Pour quand ?", "type": "date", "requis": true}, {"cle": "photos", "libelle": "Photos", "type": "photos", "requis": false, "aide": "Une photo aide à estimer plus juste"}], "options": []}'::jsonb),
  ('retoucheuse', '{"mecanique": "demande", "forme": "delai", "regle_prix": "fixe", "accepte_urgence": false, "unite": null, "duree_minutes": null, "champs": [{"cle": "retouche", "libelle": "Retouche à faire", "type": "texte_long", "requis": true}, {"cle": "echeance", "libelle": "Pour quand ?", "type": "date", "requis": false}, {"cle": "photos", "libelle": "Photos", "type": "photos", "requis": false, "aide": "Une photo aide à estimer plus juste"}], "options": []}'::jsonb),
  ('brodeur', '{"mecanique": "devis", "forme": "delai", "regle_prix": "devis", "accepte_urgence": false, "unite": null, "duree_minutes": null, "champs": [{"cle": "motif", "libelle": "Motif souhaité", "type": "texte_long", "requis": true}, {"cle": "echeance", "libelle": "Pour quand ?", "type": "date", "requis": false}, {"cle": "photos", "libelle": "Photos", "type": "photos", "requis": false, "aide": "Une photo aide à estimer plus juste"}], "options": []}'::jsonb),
  ('accessoires', '{"mecanique": "devis", "forme": "delai", "regle_prix": "devis", "accepte_urgence": false, "unite": null, "duree_minutes": null, "champs": [{"cle": "description", "libelle": "Décrivez votre besoin", "type": "texte_long", "requis": true}, {"cle": "echeance", "libelle": "Pour quand ?", "type": "date", "requis": false}, {"cle": "photos", "libelle": "Photos", "type": "photos", "requis": false, "aide": "Une photo aide à estimer plus juste"}], "options": []}'::jsonb),
  ('electricien', '{"mecanique": "devis", "forme": "creneau", "regle_prix": "fourchette", "accepte_urgence": true, "unite": null, "duree_minutes": 120, "champs": [{"cle": "probleme", "libelle": "Type de problème", "type": "choix", "requis": true, "choix": ["Panne de courant", "Prise ou interrupteur", "Tableau électrique", "Installation neuve", "Autre"]}, {"cle": "description", "libelle": "Décrivez votre besoin", "type": "texte_long", "requis": true}, {"cle": "photos", "libelle": "Photos", "type": "photos", "requis": false, "aide": "Une photo aide à estimer plus juste"}, {"cle": "adresse", "libelle": "Adresse de l''intervention", "type": "lieu", "requis": true, "aide": "Quartier et repère"}], "options": []}'::jsonb),
  ('plombier', '{"mecanique": "devis", "forme": "creneau", "regle_prix": "fourchette", "accepte_urgence": true, "unite": null, "duree_minutes": 120, "champs": [{"cle": "probleme", "libelle": "Type de problème", "type": "choix", "requis": true, "choix": ["Fuite", "Canalisation bouchée", "Chauffe-eau", "Robinetterie", "Installation neuve", "Autre"]}, {"cle": "description", "libelle": "Décrivez votre besoin", "type": "texte_long", "requis": true}, {"cle": "photos", "libelle": "Photos", "type": "photos", "requis": false, "aide": "Une photo aide à estimer plus juste"}, {"cle": "adresse", "libelle": "Adresse de l''intervention", "type": "lieu", "requis": true, "aide": "Quartier et repère"}], "options": []}'::jsonb),
  ('serrurier', '{"mecanique": "devis", "forme": "creneau", "regle_prix": "fourchette", "accepte_urgence": true, "unite": null, "duree_minutes": 60, "champs": [{"cle": "probleme", "libelle": "Type de problème", "type": "choix", "requis": true, "choix": ["Porte claquée", "Serrure cassée", "Changement de serrure", "Autre"]}, {"cle": "description", "libelle": "Décrivez votre besoin", "type": "texte_long", "requis": true}, {"cle": "photos", "libelle": "Photos", "type": "photos", "requis": false, "aide": "Une photo aide à estimer plus juste"}, {"cle": "adresse", "libelle": "Adresse de l''intervention", "type": "lieu", "requis": true, "aide": "Quartier et repère"}], "options": []}'::jsonb),
  ('climaticien', '{"mecanique": "devis", "forme": "creneau", "regle_prix": "fourchette", "accepte_urgence": true, "unite": null, "duree_minutes": 120, "champs": [{"cle": "probleme", "libelle": "Type de problème", "type": "choix", "requis": true, "choix": ["Ne refroidit plus", "Fuite", "Entretien", "Installation", "Autre"]}, {"cle": "description", "libelle": "Décrivez votre besoin", "type": "texte_long", "requis": true}, {"cle": "photos", "libelle": "Photos", "type": "photos", "requis": false, "aide": "Une photo aide à estimer plus juste"}, {"cle": "adresse", "libelle": "Adresse de l''intervention", "type": "lieu", "requis": true, "aide": "Quartier et repère"}], "options": []}'::jsonb),
  ('macon', '{"mecanique": "devis", "forme": "journee", "regle_prix": "devis", "accepte_urgence": false, "unite": null, "duree_minutes": null, "champs": [{"cle": "travaux", "libelle": "Travaux à réaliser", "type": "texte_long", "requis": true}, {"cle": "surface", "libelle": "Surface approximative (m²)", "type": "nombre", "requis": false}, {"cle": "photos", "libelle": "Photos", "type": "photos", "requis": false, "aide": "Une photo aide à estimer plus juste"}, {"cle": "adresse", "libelle": "Adresse de l''intervention", "type": "lieu", "requis": true, "aide": "Quartier et repère"}], "options": []}'::jsonb),
  ('peintre', '{"mecanique": "devis", "forme": "journee", "regle_prix": "devis", "accepte_urgence": false, "unite": null, "duree_minutes": null, "champs": [{"cle": "travaux", "libelle": "Travaux à réaliser", "type": "texte_long", "requis": true}, {"cle": "surface", "libelle": "Surface approximative (m²)", "type": "nombre", "requis": false}, {"cle": "photos", "libelle": "Photos", "type": "photos", "requis": false, "aide": "Une photo aide à estimer plus juste"}, {"cle": "adresse", "libelle": "Adresse de l''intervention", "type": "lieu", "requis": true, "aide": "Quartier et repère"}], "options": []}'::jsonb),
  ('carreleur', '{"mecanique": "devis", "forme": "journee", "regle_prix": "devis", "accepte_urgence": false, "unite": null, "duree_minutes": null, "champs": [{"cle": "travaux", "libelle": "Travaux à réaliser", "type": "texte_long", "requis": true}, {"cle": "surface", "libelle": "Surface approximative (m²)", "type": "nombre", "requis": false}, {"cle": "photos", "libelle": "Photos", "type": "photos", "requis": false, "aide": "Une photo aide à estimer plus juste"}, {"cle": "adresse", "libelle": "Adresse de l''intervention", "type": "lieu", "requis": true, "aide": "Quartier et repère"}], "options": []}'::jsonb),
  ('menuisier', '{"mecanique": "devis", "forme": "journee", "regle_prix": "devis", "accepte_urgence": false, "unite": null, "duree_minutes": null, "champs": [{"cle": "travaux", "libelle": "Travaux à réaliser", "type": "texte_long", "requis": true}, {"cle": "surface", "libelle": "Surface approximative (m²)", "type": "nombre", "requis": false}, {"cle": "photos", "libelle": "Photos", "type": "photos", "requis": false, "aide": "Une photo aide à estimer plus juste"}, {"cle": "adresse", "libelle": "Adresse de l''intervention", "type": "lieu", "requis": true, "aide": "Quartier et repère"}], "options": []}'::jsonb),
  ('soudeur', '{"mecanique": "devis", "forme": "journee", "regle_prix": "devis", "accepte_urgence": false, "unite": null, "duree_minutes": null, "champs": [{"cle": "travaux", "libelle": "Travaux à réaliser", "type": "texte_long", "requis": true}, {"cle": "surface", "libelle": "Surface approximative (m²)", "type": "nombre", "requis": false}, {"cle": "photos", "libelle": "Photos", "type": "photos", "requis": false, "aide": "Une photo aide à estimer plus juste"}, {"cle": "adresse", "libelle": "Adresse de l''intervention", "type": "lieu", "requis": true, "aide": "Quartier et repère"}], "options": []}'::jsonb),
  ('platrier', '{"mecanique": "devis", "forme": "journee", "regle_prix": "devis", "accepte_urgence": false, "unite": null, "duree_minutes": null, "champs": [{"cle": "travaux", "libelle": "Travaux à réaliser", "type": "texte_long", "requis": true}, {"cle": "surface", "libelle": "Surface approximative (m²)", "type": "nombre", "requis": false}, {"cle": "photos", "libelle": "Photos", "type": "photos", "requis": false, "aide": "Une photo aide à estimer plus juste"}, {"cle": "adresse", "libelle": "Adresse de l''intervention", "type": "lieu", "requis": true, "aide": "Quartier et repère"}], "options": []}'::jsonb),
  ('etancheiste', '{"mecanique": "devis", "forme": "journee", "regle_prix": "devis", "accepte_urgence": false, "unite": null, "duree_minutes": null, "champs": [{"cle": "travaux", "libelle": "Travaux à réaliser", "type": "texte_long", "requis": true}, {"cle": "surface", "libelle": "Surface approximative (m²)", "type": "nombre", "requis": false}, {"cle": "photos", "libelle": "Photos", "type": "photos", "requis": false, "aide": "Une photo aide à estimer plus juste"}, {"cle": "adresse", "libelle": "Adresse de l''intervention", "type": "lieu", "requis": true, "aide": "Quartier et repère"}], "options": []}'::jsonb),
  ('solaire', '{"mecanique": "devis", "forme": "journee", "regle_prix": "devis", "accepte_urgence": false, "unite": null, "duree_minutes": null, "champs": [{"cle": "travaux", "libelle": "Travaux à réaliser", "type": "texte_long", "requis": true}, {"cle": "surface", "libelle": "Surface approximative (m²)", "type": "nombre", "requis": false}, {"cle": "photos", "libelle": "Photos", "type": "photos", "requis": false, "aide": "Une photo aide à estimer plus juste"}, {"cle": "adresse", "libelle": "Adresse de l''intervention", "type": "lieu", "requis": true, "aide": "Quartier et repère"}], "options": []}'::jsonb),
  ('menage', '{"mecanique": "demande", "forme": "creneau", "regle_prix": "heure", "accepte_urgence": false, "unite": null, "duree_minutes": 180, "champs": [{"cle": "adresse", "libelle": "Adresse de l''intervention", "type": "lieu", "requis": true, "aide": "Quartier et repère"}, {"cle": "surface", "libelle": "Nombre de pièces", "type": "nombre", "requis": false}], "options": []}'::jsonb),
  ('nettoyage_event', '{"mecanique": "devis", "forme": "journee", "regle_prix": "devis", "accepte_urgence": false, "unite": null, "duree_minutes": null, "champs": [{"cle": "type_evenement", "libelle": "Type d''événement", "type": "choix", "requis": true, "choix": ["Mariage", "Baptême", "Anniversaire", "Réception d''entreprise", "Funérailles", "Autre"]}, {"cle": "nb_invites", "libelle": "Nombre d''invités", "type": "nombre", "requis": false}, {"cle": "lieu", "libelle": "Lieu de l''événement", "type": "lieu", "requis": true, "aide": "Quartier, salle ou adresse"}], "options": []}'::jsonb),
  ('repassage', '{"mecanique": "demande", "forme": "creneau", "regle_prix": "heure", "accepte_urgence": false, "unite": null, "duree_minutes": 120, "champs": [{"cle": "adresse", "libelle": "Adresse de l''intervention", "type": "lieu", "requis": true, "aide": "Quartier et repère"}], "options": []}'::jsonb),
  ('babysitter', '{"mecanique": "demande", "forme": "creneau", "regle_prix": "heure", "accepte_urgence": false, "unite": null, "duree_minutes": 240, "champs": [{"cle": "adresse", "libelle": "Adresse de l''intervention", "type": "lieu", "requis": true, "aide": "Quartier et repère"}, {"cle": "enfants", "libelle": "Nombre et âge des enfants", "type": "texte", "requis": true}], "options": []}'::jsonb),
  ('aide_seniors', '{"mecanique": "demande", "forme": "creneau", "regle_prix": "heure", "accepte_urgence": false, "unite": null, "duree_minutes": 240, "champs": [{"cle": "adresse", "libelle": "Adresse de l''intervention", "type": "lieu", "requis": true, "aide": "Quartier et repère"}, {"cle": "besoins", "libelle": "Besoins particuliers", "type": "texte_long", "requis": false}], "options": []}'::jsonb),
  ('cuisinier', '{"mecanique": "devis", "forme": "journee", "regle_prix": "devis", "accepte_urgence": false, "unite": null, "duree_minutes": null, "champs": [{"cle": "type_evenement", "libelle": "Type d''événement", "type": "choix", "requis": true, "choix": ["Mariage", "Baptême", "Anniversaire", "Réception d''entreprise", "Funérailles", "Autre"]}, {"cle": "nb_invites", "libelle": "Nombre d''invités", "type": "nombre", "requis": false}, {"cle": "lieu", "libelle": "Lieu de l''événement", "type": "lieu", "requis": true, "aide": "Quartier, salle ou adresse"}, {"cle": "menu", "libelle": "Menu souhaité", "type": "texte_long", "requis": false}], "options": []}'::jsonb),
  ('jardinier', '{"mecanique": "demande", "forme": "creneau", "regle_prix": "heure", "accepte_urgence": false, "unite": null, "duree_minutes": 180, "champs": [{"cle": "adresse", "libelle": "Adresse de l''intervention", "type": "lieu", "requis": true, "aide": "Quartier et repère"}, {"cle": "travaux", "libelle": "Travaux", "type": "texte_long", "requis": false}], "options": []}'::jsonb),
  ('deratisation', '{"mecanique": "devis", "forme": "creneau", "regle_prix": "fourchette", "accepte_urgence": true, "unite": null, "duree_minutes": 120, "champs": [{"cle": "probleme", "libelle": "Type de problème", "type": "choix", "requis": true, "choix": ["Rats", "Cafards", "Punaises de lit", "Termites", "Autre"]}, {"cle": "description", "libelle": "Décrivez votre besoin", "type": "texte_long", "requis": true}, {"cle": "photos", "libelle": "Photos", "type": "photos", "requis": false, "aide": "Une photo aide à estimer plus juste"}, {"cle": "adresse", "libelle": "Adresse de l''intervention", "type": "lieu", "requis": true, "aide": "Quartier et repère"}], "options": []}'::jsonb),
  ('demenageur', '{"mecanique": "devis", "forme": "journee", "regle_prix": "devis", "accepte_urgence": false, "unite": null, "duree_minutes": null, "champs": [{"cle": "depart", "libelle": "Adresse de départ", "type": "lieu", "requis": true}, {"cle": "arrivee", "libelle": "Adresse d''arrivée", "type": "lieu", "requis": true}, {"cle": "volume", "libelle": "Volume (nombre de pièces)", "type": "nombre", "requis": true}], "options": []}'::jsonb),
  ('coursier', '{"mecanique": "demande", "forme": "creneau", "regle_prix": "fixe", "accepte_urgence": true, "unite": null, "duree_minutes": 60, "champs": [{"cle": "depart", "libelle": "Retrait", "type": "lieu", "requis": true}, {"cle": "arrivee", "libelle": "Livraison", "type": "lieu", "requis": true}, {"cle": "colis", "libelle": "Ce qu’il faut transporter", "type": "texte", "requis": true}], "options": []}'::jsonb),
  ('mecanicien', '{"mecanique": "devis", "forme": "creneau", "regle_prix": "fourchette", "accepte_urgence": true, "unite": null, "duree_minutes": 120, "champs": [{"cle": "probleme", "libelle": "Type de problème", "type": "choix", "requis": true, "choix": ["Ne démarre pas", "Bruit anormal", "Vidange", "Freins", "Autre"]}, {"cle": "description", "libelle": "Décrivez votre besoin", "type": "texte_long", "requis": true}, {"cle": "photos", "libelle": "Photos", "type": "photos", "requis": false, "aide": "Une photo aide à estimer plus juste"}, {"cle": "adresse", "libelle": "Adresse de l''intervention", "type": "lieu", "requis": true, "aide": "Quartier et repère"}], "options": []}'::jsonb),
  ('carrossier', '{"mecanique": "devis", "forme": "delai", "regle_prix": "devis", "accepte_urgence": false, "unite": null, "duree_minutes": null, "champs": [{"cle": "degats", "libelle": "Dégâts à réparer", "type": "texte_long", "requis": true}, {"cle": "photos", "libelle": "Photos", "type": "photos", "requis": false, "aide": "Une photo aide à estimer plus juste"}], "options": []}'::jsonb),
  ('lavage_auto', '{"mecanique": "instantanee", "forme": "creneau", "regle_prix": "fixe", "accepte_urgence": false, "unite": null, "duree_minutes": 60, "champs": [{"cle": "adresse", "libelle": "Adresse de l''intervention", "type": "lieu", "requis": true, "aide": "Quartier et repère"}, {"cle": "vehicule", "libelle": "Type de véhicule", "type": "choix", "requis": true, "choix": ["Citadine", "Berline", "SUV / 4x4", "Utilitaire"]}], "options": [{"libelle": "Intérieur complet", "prix_fcfa": 5000}]}'::jsonb),
  ('chauffeur', '{"mecanique": "demande", "forme": "creneau", "regle_prix": "heure", "accepte_urgence": false, "unite": null, "duree_minutes": 120, "champs": [{"cle": "depart", "libelle": "Départ", "type": "lieu", "requis": true}, {"cle": "arrivee", "libelle": "Destination", "type": "lieu", "requis": false}], "options": []}'::jsonb),
  ('location_voiture', '{"mecanique": "demande", "forme": "journee", "regle_prix": "unite", "accepte_urgence": false, "unite": "jour", "duree_minutes": null, "champs": [{"cle": "vehicule", "libelle": "Type de véhicule", "type": "choix", "requis": true, "choix": ["Citadine", "Berline", "SUV / 4x4", "Minibus"]}, {"cle": "avec_chauffeur", "libelle": "Avec chauffeur", "type": "oui_non", "requis": false}], "options": []}'::jsonb),
  ('transport_march', '{"mecanique": "devis", "forme": "journee", "regle_prix": "devis", "accepte_urgence": false, "unite": null, "duree_minutes": null, "champs": [{"cle": "depart", "libelle": "Chargement", "type": "lieu", "requis": true}, {"cle": "arrivee", "libelle": "Livraison", "type": "lieu", "requis": true}, {"cle": "marchandise", "libelle": "Marchandise et volume", "type": "texte_long", "requis": true}], "options": []}'::jsonb),
  ('cours_particuliers', '{"mecanique": "instantanee", "forme": "creneau", "regle_prix": "heure", "accepte_urgence": false, "unite": null, "duree_minutes": 90, "champs": [{"cle": "niveau", "libelle": "Niveau", "type": "choix", "requis": true, "choix": ["Primaire", "Collège", "Lycée", "Supérieur", "Adulte"]}, {"cle": "format", "libelle": "Format", "type": "choix", "requis": true, "choix": ["À domicile", "En ligne"]}, {"cle": "objectif", "libelle": "Objectif", "type": "texte_long", "requis": false}, {"cle": "matiere", "libelle": "Matière", "type": "texte", "requis": true}], "options": []}'::jsonb),
  ('prof_langues', '{"mecanique": "instantanee", "forme": "creneau", "regle_prix": "heure", "accepte_urgence": false, "unite": null, "duree_minutes": 60, "champs": [{"cle": "niveau", "libelle": "Niveau", "type": "choix", "requis": true, "choix": ["Primaire", "Collège", "Lycée", "Supérieur", "Adulte"]}, {"cle": "format", "libelle": "Format", "type": "choix", "requis": true, "choix": ["À domicile", "En ligne"]}, {"cle": "objectif", "libelle": "Objectif", "type": "texte_long", "requis": false}, {"cle": "langue", "libelle": "Langue", "type": "choix", "requis": true, "choix": ["Français", "Anglais", "Wolof", "Arabe", "Espagnol", "Autre"]}], "options": []}'::jsonb),
  ('formateur', '{"mecanique": "instantanee", "forme": "creneau", "regle_prix": "heure", "accepte_urgence": false, "unite": null, "duree_minutes": 120, "champs": [{"cle": "sujet", "libelle": "Sujet de la formation", "type": "texte", "requis": true}, {"cle": "participants", "libelle": "Nombre de participants", "type": "nombre", "requis": false}, {"cle": "format", "libelle": "Format", "type": "choix", "requis": true, "choix": ["Présentiel", "En ligne"]}], "options": []}'::jsonb),
  ('dev_web', '{"mecanique": "devis", "forme": "delai", "regle_prix": "devis", "accepte_urgence": false, "unite": null, "duree_minutes": null, "champs": [{"cle": "description", "libelle": "Décrivez votre besoin", "type": "texte_long", "requis": true}, {"cle": "echeance", "libelle": "Pour quand ?", "type": "date", "requis": false}, {"cle": "budget", "libelle": "Budget (FCFA)", "type": "nombre", "requis": false}], "options": []}'::jsonb),
  ('traducteur', '{"mecanique": "devis", "forme": "delai", "regle_prix": "devis", "accepte_urgence": false, "unite": null, "duree_minutes": null, "champs": [{"cle": "langues", "libelle": "De quelle langue vers quelle langue", "type": "texte", "requis": true}, {"cle": "volume", "libelle": "Nombre de pages", "type": "nombre", "requis": true}, {"cle": "echeance", "libelle": "Pour quand ?", "type": "date", "requis": true}], "options": [{"libelle": "Traduction urgente (48 h)", "prix_fcfa": 15000}]}'::jsonb),
  ('comptable', '{"mecanique": "devis", "forme": "delai", "regle_prix": "devis", "accepte_urgence": false, "unite": null, "duree_minutes": null, "champs": [{"cle": "description", "libelle": "Décrivez votre besoin", "type": "texte_long", "requis": true}, {"cle": "echeance", "libelle": "Pour quand ?", "type": "date", "requis": false}], "options": []}'::jsonb),
  ('assistant_admin', '{"mecanique": "devis", "forme": "delai", "regle_prix": "devis", "accepte_urgence": false, "unite": null, "duree_minutes": null, "champs": [{"cle": "description", "libelle": "Décrivez votre besoin", "type": "texte_long", "requis": true}, {"cle": "echeance", "libelle": "Pour quand ?", "type": "date", "requis": false}], "options": []}'::jsonb)
  ) as v(cle, gabarit)
 where c.key = v.cle;

-- ---------------------------------------------------------------------------
-- Reprise de l'existant : chaque fiche reçoit une première prestation, tirée
-- de son métier et de son tarif. Sans elle, les fiches existantes seraient
-- vides dans le nouvel écran.
-- ---------------------------------------------------------------------------
insert into public.prestations
  (prestataire_id, titre, mecanique, forme, accepte_urgence, regle_prix,
   prix_fcfa, unite, duree_minutes, champs)
select
  p.id,
  m.label,
  coalesce(m.gabarit->>'mecanique', 'demande'),
  coalesce(m.gabarit->>'forme', 'journee'),
  coalesce((m.gabarit->>'accepte_urgence')::boolean, false),
  -- Le tarif existant était un « à partir de » : pour un métier sur devis, il
  -- devient un prix indicatif ; ailleurs, un prix de base.
  case
    when p.a_partir_de_fcfa is null then 'devis'
    -- Pour un métier sur devis, l'ancien tarif était un plancher pour
    -- l'ensemble — jamais un prix par personne ou par heure.
    when m.gabarit->>'mecanique' = 'devis' then 'devis'
    when m.gabarit->>'regle_prix' in ('devis', 'fourchette') then 'devis'
    when m.gabarit->>'regle_prix' = 'unite' then 'unite'
    when m.gabarit->>'regle_prix' = 'heure' then 'heure'
    else 'fixe'
  end,
  p.a_partir_de_fcfa,
  case when m.gabarit->>'regle_prix' = 'unite' and m.gabarit->>'mecanique' <> 'devis'
            and p.a_partir_de_fcfa is not null
       then m.gabarit->>'unite' end,
  case when coalesce(m.gabarit->>'forme', 'journee') = 'creneau'
       then coalesce((m.gabarit->>'duree_minutes')::integer, 60) end,
  coalesce(m.gabarit->'champs', '[]'::jsonb)
from public.prestataires p
join public.categories m on m.id = p.category_id
where not exists (select 1 from public.prestations s where s.prestataire_id = p.id);

-- Et les options courantes du métier.
insert into public.prestation_options (prestation_id, libelle, prix_fcfa, quantite_max, ordre)
select s.id,
       o->>'libelle',
       coalesce((o->>'prix_fcfa')::integer, 0),
       coalesce((o->>'quantite_max')::smallint, 1),
       (row_number() over (partition by s.id order by ordinalite))::smallint
from public.prestations s
join public.prestataires p on p.id = s.prestataire_id
join public.categories m on m.id = p.category_id
cross join lateral jsonb_array_elements(coalesce(m.gabarit->'options', '[]'::jsonb))
     with ordinality as t(o, ordinalite)
where not exists (select 1 from public.prestation_options x where x.prestation_id = s.id);
