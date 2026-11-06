-- Annonce d'une nouvelle version des textes (06/11/2026, docs/legal/annonce-0.5.md).
-- Présentée, fermée et acceptée restent trois choses distinctes ; rien n'écrit l'acceptation.
-- Transaction annulée : aucune notification ne reste, aucun push ne part (type sans push).
begin;
create extension if not exists pgtap with schema extensions;
select plan(30);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a4000000-0000-4000-8000-000000000001', 'ancien@tests.sn',   '{"nom_complet": "Ancien Client", "role": "client", "conditions": "0.4"}'),
  ('a4000000-0000-4000-8000-000000000002', 'nouveau@tests.sn',  '{"nom_complet": "Nouveau Client", "role": "client", "conditions": "0.5"}'),
  ('a4000000-0000-4000-8000-000000000003', 'avant@tests.sn',    '{"nom_complet": "Compte Avant", "role": "prestataire"}'),
  ('a4000000-0000-4000-8000-000000000004', 'super4@tests.sn',   '{"nom_complet": "Super Annonce", "role": "client", "conditions": "0.4"}');
insert into public.admin_membres (profil_id, role_cle) values ('a4000000-0000-4000-8000-000000000004', 'super_admin');
-- Un téléphone enregistré : un push partirait pour une notification ordinaire.
insert into public.appareils (jeton, profil_id, plateforme)
values ('ExponentPushToken[annonce-test]', 'a4000000-0000-4000-8000-000000000001', 'ios');

create temp table acceptations_avant on commit drop as
  select id, conditions_version, conditions_acceptees_le from public.profils
   where id::text like 'a4000000-%';
grant select on acceptations_avant to authenticated;

-- Brouillon : rien n'est montré, rien ne se note.
select set_config('request.jwt.claims', '{"sub": "a4000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
set local role authenticated;
select is((select count(*) from public.mon_annonce_conditions()), 0::bigint, 'brouillon : aucune annonce montrée');
select throws_ok($$ select public.noter_annonce_conditions('0.5', 'presentee', 'site', auth.uid()) $$, 'P0002', null,
  'brouillon : rien ne se note');
select throws_ok($$ select * from public.annonces_conditions $$, '42501', null, 'annonces : aucune lecture directe');
select throws_ok($$ insert into public.annonces_presentations (profil_id, version, canal_presentation)
                    values ('a4000000-0000-4000-8000-000000000001', '0.5', 'site') $$, '42501', null,
  'présentations : aucune écriture directe');

-- Publication : réservée au Super Admin avec second facteur.
select throws_ok($$ select public.admin_publier_annonce_conditions('0.5', 'essai') $$, '42501', null,
  'un client ne publie pas');
reset role;
select set_config('request.jwt.claims', '{"sub": "a4000000-0000-4000-8000-000000000004", "role": "authenticated", "aal": "aal2"}', true);
set local role authenticated;
select throws_ok($$ select public.admin_publier_annonce_conditions('0.5', '') $$, '22023', null, 'une raison est exigée');
select throws_ok($$ select public.admin_publier_annonce_conditions('0.5', 'Sans date') $$, '22023', null,
  'sans date d''effet arbitrée : publication refusée (CGU, article 2)');
reset role;
-- Arbitrage supposé pour la suite : 15 jours depuis la première présentation.
update public.annonces_conditions set delai_jours = 15 where version = '0.5';
set local role authenticated;
create temp table publication on commit drop as select public.admin_publier_annonce_conditions('0.5', 'Test pgTAP') as n;
reset role;
select is((select count(*) from public.notifications n
            where n.type = 'annonce' and n.destinataire_id::text like 'a4000000-%'),
          3::bigint, 'une notification par compte concerné (0.4 déclarée ou aucune version), pas pour le compte en 0.5');
select is((select count(*) from public.notifications
            where type = 'annonce' and destinataire_id = 'a4000000-0000-4000-8000-000000000002'),
          0::bigint, 'inscrit en 0.5 : pas d''annonce');
select ok((select publiee_le is not null from public.annonces_conditions where version = '0.5'), 'date de début d''information posée');
select is((select count(*) from public.envois_push where destinataire_id = 'a4000000-0000-4000-8000-000000000001'),
          0::bigint, 'aucun push pour une annonce, même avec un téléphone enregistré');
-- Contre-épreuve : une notification ordinaire au même compte part bien en push.
insert into public.notifications (destinataire_id, type, titre, corps)
values ('a4000000-0000-4000-8000-000000000001', 'securite', 'Contre-épreuve', 'push attendu');
select is((select count(*) from public.envois_push where destinataire_id = 'a4000000-0000-4000-8000-000000000001'),
          1::bigint, 'contre-épreuve : une notification ordinaire part en push');
select is((select count(*) from public.journal_admin where action = 'annonce.publier' and ressource_id = '0.5'),
          1::bigint, 'publication journalisée');
-- Rejouée : ni nouvelle date ni nouvelles notifications.
select set_config('request.jwt.claims', '{"sub": "a4000000-0000-4000-8000-000000000004", "role": "authenticated", "aal": "aal2"}', true);
set local role authenticated;
select is(public.admin_publier_annonce_conditions('0.5', 'Rejeu'), 0, 'rejouée : aucune notification de plus');

-- Le compte ancien la voit ; la date d'effet suit le délai arbitré.
select set_config('request.jwt.claims', '{"sub": "a4000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
select is((select version from public.mon_annonce_conditions()), '0.5', 'compte existant : annonce 0.5 montrée');
select is((select date_effet from public.mon_annonce_conditions()), (now() at time zone 'Africa/Dakar')::date + 15,
  'pas encore présentée : délai compté depuis aujourd''hui (l''affichage la présente)');
select public.noter_annonce_conditions('0.5', 'presentee', 'application', auth.uid(), '29');
select public.noter_annonce_conditions('0.5', 'presentee', 'site', auth.uid());
select is((select canal_presentation || '|' || build_presentation from public.annonces_presentations
            where profil_id = 'a4000000-0000-4000-8000-000000000001'), 'application|29',
  'deux appareils : la première présentation compte, une seule fois');
select is((select fermee_le from public.annonces_presentations where profil_id = 'a4000000-0000-4000-8000-000000000001'),
  null::timestamptz, 'présentée n''est pas fermée');
select is((select count(*) from public.mon_annonce_conditions()), 1::bigint, 'présentée : toujours affichée');
select public.noter_annonce_conditions('0.5', 'fermee', 'site', auth.uid());
select is((select count(*) from public.mon_annonce_conditions()), 0::bigint, 'fermée : plus affichée, sur tous les appareils');
select throws_ok($$ select public.noter_annonce_conditions('0.5', 'acceptee', 'site', auth.uid()) $$, '22023', null,
  'aucun événement « acceptée »');
select throws_ok($$ select public.noter_annonce_conditions('0.5', 'fermee', 'site', 'a4000000-0000-4000-8000-000000000003') $$,
  '22023', null, 'une note au nom d''un autre compte est refusée (changement de compte, file hors ligne)');
select is((select fermee_le from public.annonces_presentations where profil_id = 'a4000000-0000-4000-8000-000000000003'),
  null::timestamptz, 'rien n''est noté pour l''autre compte');

-- Fermée sans présentation préalable (hors ligne) : les deux sont notées.
select set_config('request.jwt.claims', '{"sub": "a4000000-0000-4000-8000-000000000003", "role": "authenticated"}', true);
select public.noter_annonce_conditions('0.5', 'fermee', 'application', auth.uid());
select is((select (presentee_le is not null and fermee_le is not null)::text from public.annonces_presentations
            where profil_id = 'a4000000-0000-4000-8000-000000000003'), 'true', 'fermée d''emblée : présentée aussi');
-- Le compte en 0.5 ne peut rien noter.
select set_config('request.jwt.claims', '{"sub": "a4000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
select throws_ok($$ select public.noter_annonce_conditions('0.5', 'presentee', 'site', auth.uid()) $$, 'P0002', null,
  'compte non concerné : rien à noter');

-- Arbitrage par délai : date d'effet = première présentation + délai.
reset role;
update public.annonces_presentations set fermee_le = null, canal_fermeture = null,
       presentee_le = timestamptz '2026-11-10 09:00+00'
 where profil_id = 'a4000000-0000-4000-8000-000000000001';
select set_config('request.jwt.claims', '{"sub": "a4000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
set local role authenticated;
select is((select date_effet from public.mon_annonce_conditions()), date '2026-11-25', 'délai arbitré : compté depuis la présentation');
reset role;

-- Suivi : les notifiés sont ceux de cette version, pas toute notification « annonce ».
insert into public.annonces_conditions (version, date_version, titre_fr, titre_en, corps_fr, corps_en)
values ('0.6', date '2026-12-01', 'Essai', 'Test', 'Essai', 'Test');
select set_config('request.jwt.claims', '{"sub": "a4000000-0000-4000-8000-000000000004", "role": "authenticated", "aal": "aal2"}', true);
set local role authenticated;
select is((select notifies from public.admin_annonce_conditions_suivi('0.5')), (select n::bigint from publication),
  'suivi 0.5 : autant de notifiés que de notifications écrites à sa publication');
select is((select notifies from public.admin_annonce_conditions_suivi('0.6')), 0::bigint,
  'suivi 0.6 non publiée : aucun notifié, malgré les notifications de la 0.5');
reset role;

-- Aucune acceptation touchée.
select is((select count(*) from public.profils p join acceptations_avant a using (id)
            where p.conditions_version is distinct from a.conditions_version
               or p.conditions_acceptees_le is distinct from a.conditions_acceptees_le),
          0::bigint, 'aucune version acceptée ni date d''acceptation modifiée');
select is((select conditions_version from public.profils where id = 'a4000000-0000-4000-8000-000000000001'), '0.4',
  'le compte ancien reste en 0.4 acceptée');

select * from finish();
rollback;
