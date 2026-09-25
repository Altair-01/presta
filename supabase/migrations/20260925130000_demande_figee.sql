-- La demande est figée au moment de l'envoi.
--
-- Une demande est un document daté. Si le prestataire renomme sa prestation,
-- change ses questions ou la masque, la conversation doit toujours montrer ce
-- qui a été demandé — et le client doit pouvoir le relire, même quand la
-- prestation ne lui est plus visible.
--
-- On garde donc, à côté des réponses brutes, leur version lisible : le titre de
-- la prestation, sa mécanique, et chaque question avec son libellé.

alter table public.reservations
  add column if not exists prestation_titre text,
  add column if not exists prestation_mecanique text
    check (prestation_mecanique is null or prestation_mecanique in ('instantanee', 'demande', 'devis')),
  add column if not exists reponses_libellees jsonb not null default '[]'::jsonb;

alter table public.reservations
  drop constraint if exists reservations_reponses_libellees_forme,
  add constraint reservations_reponses_libellees_forme check (
    jsonb_typeof(reponses_libellees) = 'array' and pg_column_size(reponses_libellees) <= 24576
  );

create or replace function public.reservations_depuis_prestation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  p public.prestations;
  champ jsonb;
  valeur text;
  propres jsonb := '{}'::jsonb;
  libellees jsonb := '[]'::jsonb;
  choix jsonb;
  opt public.prestation_options;
  qte integer;
  options_resolues jsonb := '[]'::jsonb;
  total_options integer := 0;
  base integer;
begin
  -- En modification, rien de tout cela ne bouge : c'est ce qui a été demandé.
  -- Les traitements serveur (migrations, tâches planifiées) gardent la main.
  -- Attention : dans une fonction à privilèges élevés, `current_user` vaut le
  -- propriétaire de la fonction, jamais « authenticated ». Seul le jeton dit
  -- qui appelle ; sans jeton, c'est le serveur.
  if tg_op = 'UPDATE' and coalesce(auth.role(), '') not in ('authenticated', 'anon') then
    return new;
  end if;
  if tg_op = 'UPDATE' then
    new.prestation_id := old.prestation_id;
    new.reponses := old.reponses;
    new.options_choisies := old.options_choisies;
    new.quantite := old.quantite;
    new.urgence := old.urgence;
    new.hors_calendrier := old.hors_calendrier;
    new.estimation_fcfa := old.estimation_fcfa;
    new.estimation_max_fcfa := old.estimation_max_fcfa;
    new.prestation_titre := old.prestation_titre;
    new.prestation_mecanique := old.prestation_mecanique;
    new.reponses_libellees := old.reponses_libellees;
    return new;
  end if;

  -- Demande à l'ancienne : on neutralise tout ce qui pourrait avoir été glissé.
  if new.prestation_id is null then
    new.reponses := '{}'::jsonb;
    new.options_choisies := '[]'::jsonb;
    new.quantite := null;
    new.urgence := false;
    new.hors_calendrier := false;
    new.estimation_fcfa := null;
    new.estimation_max_fcfa := null;
    new.prestation_titre := null;
    new.prestation_mecanique := null;
    new.reponses_libellees := '[]'::jsonb;
    return new;
  end if;

  select * into p from public.prestations
   where id = new.prestation_id and prestataire_id = new.prestataire_id and actif;
  if not found then
    raise exception 'Cette prestation n''est plus proposée'
      using errcode = 'P0001', hint = 'prestation_invalide';
  end if;

  -- Réponses : on ne garde que les questions de la prestation, et on exige
  -- celles qui sont obligatoires. Les photos arrivent ensuite dans le fil.
  for champ in select * from jsonb_array_elements(p.champs) loop
    valeur := nullif(btrim(new.reponses ->> (champ ->> 'cle')), '');
    if valeur is not null then
      if char_length(valeur) > 1000 then
        raise exception 'Réponse trop longue : %', champ ->> 'libelle'
          using errcode = 'P0001', hint = 'reponse_trop_longue';
      end if;
      propres := propres || jsonb_build_object(champ ->> 'cle', valeur);
      libellees := libellees || jsonb_build_array(jsonb_build_object(
        'libelle', champ ->> 'libelle',
        'valeur', case when champ ->> 'type' = 'oui_non'
                       then case when valeur in ('true', 'oui') then 'Oui' else 'Non' end
                       else valeur end));
    elsif coalesce((champ ->> 'requis')::boolean, false) and champ ->> 'type' <> 'photos' then
      raise exception 'Réponse manquante : %', champ ->> 'libelle'
        using errcode = 'P0001', hint = 'reponse_manquante';
    end if;
  end loop;
  new.reponses := propres;
  new.reponses_libellees := libellees;
  new.prestation_titre := p.titre;
  new.prestation_mecanique := p.mecanique;

  -- Options : le client n'envoie que l'identifiant et la quantité ; le libellé
  -- et le prix sont relus ici.
  for choix in select * from jsonb_array_elements(new.options_choisies) loop
    select * into opt from public.prestation_options
     where id = (choix ->> 'id')::uuid and prestation_id = p.id and actif;
    if not found then
      raise exception 'Une option choisie n''est plus proposée'
        using errcode = 'P0001', hint = 'option_invalide';
    end if;
    qte := least(greatest(coalesce((choix ->> 'quantite')::integer, 1), 1), opt.quantite_max);
    options_resolues := options_resolues || jsonb_build_array(jsonb_build_object(
      'id', opt.id, 'libelle', opt.libelle, 'prix_fcfa', opt.prix_fcfa, 'quantite', qte));
    total_options := total_options + opt.prix_fcfa * qte;
  end loop;
  new.options_choisies := options_resolues;

  if new.urgence and not p.accepte_urgence then
    raise exception 'Ce prestataire n''intervient pas en urgence pour cette prestation'
      using errcode = 'P0001', hint = 'urgence_non_proposee';
  end if;

  -- Un rendez-vous dure ce que dure la prestation, pas ce que le client écrit.
  if p.forme = 'creneau' and not new.urgence then
    if new.type_creneau <> 'horaire' then
      raise exception 'Cette prestation se réserve sur un créneau horaire'
        using errcode = 'P0001', hint = 'creneau_attendu';
    end if;
    new.duree_heures := round(p.duree_minutes / 60.0, 2);
  end if;

  new.hors_calendrier := p.forme = 'delai' or new.urgence;

  -- Estimation, à titre indicatif : le prix se confirme avec le prestataire.
  base := case p.regle_prix
    when 'fixe' then p.prix_fcfa
    when 'fourchette' then p.prix_fcfa
    when 'unite' then p.prix_fcfa * coalesce(new.quantite, 1)
    when 'heure' then round(p.prix_fcfa * case
                        when new.type_creneau = 'horaire' then new.duree_heures
                        else coalesce(new.quantite, 1) end)::integer
    else null
  end;
  new.estimation_fcfa := case when base is not null then base + total_options end;
  new.estimation_max_fcfa := case when p.regle_prix = 'fourchette' then p.prix_max_fcfa + total_options end;

  return new;
end;
$$;

revoke all on function public.reservations_depuis_prestation() from public, anon, authenticated;

-- Les demandes déjà envoyées avec une prestation reçoivent leur version figée.
update public.reservations r
   set prestation_titre = s.titre,
       prestation_mecanique = s.mecanique,
       reponses_libellees = coalesce((
         select jsonb_agg(jsonb_build_object(
                  'libelle', c ->> 'libelle',
                  'valeur', case when c ->> 'type' = 'oui_non'
                                 then case when r.reponses ->> (c ->> 'cle') in ('true', 'oui') then 'Oui' else 'Non' end
                                 else r.reponses ->> (c ->> 'cle') end)
                order by o)
           from jsonb_array_elements(s.champs) with ordinality as t(c, o)
          where r.reponses ? (c ->> 'cle')), '[]'::jsonb)
  from public.prestations s
 where r.prestation_id = s.id and r.prestation_titre is null;
