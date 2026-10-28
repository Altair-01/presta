-- D4, migration B : reprise des demandes déjà enregistrées. ISOLÉE de la migration A parce qu'elle
-- modifie des données de production : à valider explicitement avant `pousser-migrations.sh`.
-- Voir docs/product/08-d4-adresse.md (périmètre, effets, retour arrière).
--
-- Concerne les réservations JAMAIS confirmées (en attente, refusées, annulées sans événement
-- « confirmee » dans leur historique) : leur adresse ne devait pas être visible du prestataire.
-- Les réservations confirmées ou terminées ne sont pas touchées (l'adresse y est légitime).
--
--   * l'adresse (`lieu`, réponses aux questions « lieu ») passe dans `reservations_adresses` ;
--   * `lieu` est vidé, la réponse « lieu » retirée de `reponses` et `reponses_libellees` ;
--   * le premier message du fil (type `demande`, écrit par le serveur, pas par une personne) voit
--     l'adresse remplacée par « [adresse communiquée à la confirmation] ».
-- Idempotente : relancée, elle ne trouve plus rien. Les déclencheurs restent actifs (sur Supabase
-- hébergé, `postgres` n'est pas superutilisateur) : `updated_at` des réservations reprises avance.
-- Hors de portée : les e-mails et notifications push déjà envoyés.

create temporary table d4_cibles as
select r.id, coalesce(r.serie_id, r.id) as cle_adresse, r.lieu, r.reponses, r.reponses_libellees, r.prestation_id
  from public.reservations r
 where r.statut in ('en_attente', 'refusee', 'annulee')
   and not exists (select 1 from public.evenements_reservation e where e.reservation_id = r.id and e.type = 'confirmee');

-- L'adresse de chaque cible : `lieu`, sinon la réponse à la première question « lieu ».
create temporary table d4_adresses as
select c.id, c.cle_adresse,
       left(coalesce(nullif(btrim(c.lieu), ''),
                     (select nullif(btrim(c.reponses ->> (ch ->> 'cle')), '')
                        from public.prestations p, jsonb_array_elements(p.champs) ch
                       where p.id = c.prestation_id and ch ->> 'type' = 'lieu'
                         and nullif(btrim(c.reponses ->> (ch ->> 'cle')), '') is not null
                       limit 1)), 200) as adresse
  from d4_cibles c;

insert into public.reservations_adresses (reservation_id, adresse, partage_anticipe)
select distinct on (a.cle_adresse) a.cle_adresse, a.adresse, false
  from d4_adresses a
 where a.adresse is not null
   and exists (select 1 from public.reservations r where r.id = a.cle_adresse)
 order by a.cle_adresse, (a.id = a.cle_adresse) desc
on conflict (reservation_id) do nothing;


-- Réservations : `lieu` vidé, réponses « lieu » retirées.
update public.reservations r
   set lieu = null,
       reponses = r.reponses - coalesce((
         select array_agg(ch ->> 'cle') from public.prestations p, jsonb_array_elements(p.champs) ch
          where p.id = r.prestation_id and ch ->> 'type' = 'lieu'), '{}'::text[]),
       reponses_libellees = coalesce((
         select jsonb_agg(l) from jsonb_array_elements(r.reponses_libellees) l
          where l ->> 'libelle' not in (
            select ch ->> 'libelle' from public.prestations p, jsonb_array_elements(p.champs) ch
             where p.id = r.prestation_id and ch ->> 'type' = 'lieu')), '[]'::jsonb)
  from d4_cibles c
 where r.id = c.id;

-- Premier message du fil : l'adresse remplacée.
update public.messages m
   set contenu = replace(m.contenu, a.adresse, '[adresse communiquée à la confirmation]')
  from d4_adresses a
  join public.reservations r on r.id = a.id
 where m.type = 'demande' and m.reservation_id = r.id
   and a.adresse is not null and char_length(a.adresse) >= 4
   and position(a.adresse in m.contenu) > 0;


do $$
begin
  raise notice 'D4 reprise : % réservations jamais confirmées, % adresses mises à l''abri.',
    (select count(*) from d4_cibles), (select count(*) from d4_adresses where adresse is not null);
end;
$$;
drop table d4_adresses;
drop table d4_cibles;
