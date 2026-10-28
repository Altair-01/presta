-- Revue externe du 28/10/2026 : PK-15 et fuseau horaire.
--
-- PK-15 — une demande « hors calendrier » (livraison, urgence : `hors_calendrier`) n'était contrôlée
-- qu'à l'envoi ; à la confirmation, le déclencheur rendait la main sans rien vérifier. Une livraison
-- dont la date était passée se confirmait comme une prestation à venir. Désormais, sa confirmation
-- est refusée quand sa date (ou le dernier jour de sa période) est passée : `creneau_indisponible`,
-- détail `date_passee`, comme pour les autres demandes. Le jour même reste confirmable (une urgence
-- est du jour, une livraison peut être due aujourd'hui). La clôture d'une prestation réellement faite
-- ne passe pas par là (`declarer_prestation_terminee`, `valider_prestation`) : rien ne change pour elle.
--
-- Fuseau — le jour métier est celui de Dakar. Les fonctions qui lisaient `current_date` (ou
-- `now()::date`) suivaient le fuseau de la connexion SQL : base en UTC (= Dakar, sans heure d'été),
-- donc juste aujourd'hui, mais fausse pour une session réglée autrement (outil d'administration,
-- script). Elles reçoivent `timezone = 'Africa/Dakar'` au niveau de la fonction : `current_date` y
-- est le jour de Dakar quelle que soit la session, sans réécrire leur corps. Africa/Dakar = UTC+0
-- toute l'année : aucun horodatage rendu ne change. À reprendre dans toute redéfinition ultérieure
-- (un `create or replace` sans `set timezone` retire le réglage) : `supabase/tests/38` le vérifie.

create or replace function public.reservations_verifier_creneau()
returns trigger
language plpgsql
set search_path = public
set timezone = 'Africa/Dakar'
as $$
declare
  motif text;
  aujourdhui date := (now() at time zone 'Africa/Dakar')::date;
begin
  if tg_op = 'INSERT' or (new.statut = 'confirmee' and old.statut is distinct from 'confirmee') then
    perform pg_advisory_xact_lock(hashtextextended('presta-reservations:' || new.prestataire_id::text, 0));
  end if;
  if new.hors_calendrier then
    if tg_op = 'INSERT' and new.date_evenement < aujourdhui then
      raise exception 'Cette date est passée'
        using errcode = 'P0001', hint = 'creneau_indisponible', detail = 'date_passee';
    end if;
    -- PK-15 : pas de confirmation d'une date ou d'une période entièrement passée.
    if tg_op = 'UPDATE' and new.statut = 'confirmee' and old.statut is distinct from 'confirmee'
       and coalesce(new.date_fin, new.date_evenement) < aujourdhui then
      raise exception 'La date de cette demande est passée'
        using errcode = 'P0001', hint = 'creneau_indisponible', detail = 'date_passee';
    end if;
    return new;
  end if;

  if tg_op = 'INSERT' then
    if not public.creneau_disponible(new.prestataire_id, new.type_creneau, new.date_evenement,
                                     new.heure_debut, new.duree_heures, new.date_fin) then
      raise exception 'Ce créneau n''est pas disponible chez ce prestataire'
        using errcode = 'P0001', hint = 'creneau_indisponible', detail = public.motif_creneau_refuse(new);
    end if;
  elsif new.statut = 'confirmee' and old.statut is distinct from 'confirmee' then
    if not public.creneau_disponible(new.prestataire_id, new.type_creneau, new.date_evenement,
                                     new.heure_debut, new.duree_heures, new.date_fin, new.id) then
      motif := public.motif_creneau_refuse(new);
      raise exception '%', case motif
          when 'date_passee' then 'La date de cette demande est passée'
          when 'ferme' then 'Ce créneau est en dehors des horaires du prestataire'
          else 'Ce créneau est déjà confirmé pour une autre réservation'
        end
        using errcode = 'P0001', hint = 'creneau_indisponible', detail = motif;
    end if;
  end if;
  return new;
end;
$$;

-- Le jour de Dakar, quelle que soit la session.
do $$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and p.proname in ('calendrier_prestataire', 'rechercher_prestataires', 'reservations_guard_update',
                         'reservations_cloture_etats', 'declarer_prestation_terminee', 'ouvrir_litige',
                         'demander_mes_donnees', 'admin_creer_demande_donnees', 'admin_actions_requises',
                         'admin_exporter', 'admin_tableau_de_bord', 'consigner_suppression_compte',
                         'preparer_suppression_compte', 'creneau_disponible', 'motif_creneau_refuse',
                         'creneau_dans_les_horaires', 'ouvertures_du_jour', 'horaires_publies',
                         'debut_creneau', 'proposer_report', 'repondre_report', 'relancer_prestataires')
  loop
    execute format('alter function %s set timezone = %L', f, 'Africa/Dakar');
  end loop;
end;
$$;
