-- Notifications dans les deux langues (04/11/2026) : `textes` porte le français et l'anglais,
-- `titre` et `corps` restent dans la langue du destinataire (push, builds anciennes).
begin;
create extension if not exists pgtap with schema extensions;
select plan(13);

insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-4000-8000-000000000001', 'awa@courriel.sn',  '{"nom_complet": "Awa Test", "role": "client"}'),
  ('a0000000-0000-4000-8000-000000000002', 'pape@courriel.sn', '{"nom_complet": "Pape Test", "role": "prestataire"}');
insert into public.prestataires (id, profil_id, category_id, nom_entreprise, region, verifie, verifie_at) values
  ('b0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002',
   (select id from public.categories where parent_id is not null order by sort_order limit 1), 'Atelier Pape', 'dakar', true, now());
-- Awa lit en anglais, Pape en français.
insert into public.langues_profils (profil_id, langue) values ('a0000000-0000-4000-8000-000000000001', 'en');

-- ─── Nouvelle demande : au prestataire, en français, avec l'anglais à côté ──
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
set local role authenticated;
insert into public.reservations (id, prestataire_id, client_id, date_evenement)
values ('c0000000-0000-4000-8000-000000000001', 'b0000000-0000-4000-8000-000000000001',
        'a0000000-0000-4000-8000-000000000001', current_date + 1);
reset role;

select is(
  (select titre from public.notifications where destinataire_id = 'a0000000-0000-4000-8000-000000000002' and type = 'nouvelle_demande'),
  'Nouvelle demande',
  'le titre reste dans la langue du destinataire'
);
select is(
  (select textes -> 'en' ->> 'titre' from public.notifications
    where destinataire_id = 'a0000000-0000-4000-8000-000000000002' and type = 'nouvelle_demande'),
  'New request',
  'la notification porte aussi son titre anglais'
);
select ok(
  (select textes -> 'en' ->> 'corps' like 'Awa Test · % h to reply.' and textes -> 'fr' ->> 'corps' like 'Awa Test · % h pour répondre.'
     from public.notifications where destinataire_id = 'a0000000-0000-4000-8000-000000000002' and type = 'nouvelle_demande'),
  'et son corps dans les deux langues, le nom du client inchangé'
);

-- ─── Confirmation : au client, en anglais, avec le français à côté ──────────
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000002", "role": "authenticated"}', true);
set local role authenticated;
update public.reservations set statut = 'confirmee' where id = 'c0000000-0000-4000-8000-000000000001';
reset role;

select is(
  (select array[titre, textes -> 'fr' ->> 'titre'] from public.notifications
    where destinataire_id = 'a0000000-0000-4000-8000-000000000001' and type = 'reservation_confirmee'),
  array['Booking confirmed', 'Réservation confirmée'],
  'le client anglophone reçoit l''anglais, et le français est gardé'
);
select ok(
  (select textes -> 'fr' ->> 'corps' like 'Atelier Pape a confirmé : %' and textes -> 'en' ->> 'corps' like 'Atelier Pape confirmed: %'
     from public.notifications where destinataire_id = 'a0000000-0000-4000-8000-000000000001' and type = 'reservation_confirmee'),
  'le créneau est écrit dans chaque langue'
);

-- ─── Rappel la veille ───────────────────────────────────────────────────────
select is(public.envoyer_rappels(), 1, 'le rappel part');
select is(
  (select count(*)::int from public.notifications
    where reservation_id = 'c0000000-0000-4000-8000-000000000001' and type = 'rappel'
      and textes -> 'fr' ->> 'titre' = 'C''est demain' and textes -> 'en' ->> 'titre' = 'It''s tomorrow'),
  2,
  'les deux rappels portent les deux langues'
);

-- ─── Invariant : la langue du destinataire = titre et corps ─────────────────
select is(
  (select count(*)::int from public.notifications n
    where n.destinataire_id in ('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000002')
      and (n.textes -> public.langue_de(n.destinataire_id) ->> 'titre' is distinct from n.titre
           or n.textes -> public.langue_de(n.destinataire_id) ->> 'corps' is distinct from n.corps
           or n.textes -> 'fr' is null or n.textes -> 'en' is null)),
  0,
  'chaque notification : deux langues, et celle du destinataire identique à titre et corps'
);

-- ─── Repli : une notification écrite sans textes garde sa langue ────────────
insert into public.notifications (destinataire_id, type, titre, corps)
values ('a0000000-0000-4000-8000-000000000001', 'securite', 'Phone number saved', 'Your number is now saved.');
select is(
  (select textes from public.notifications where destinataire_id = 'a0000000-0000-4000-8000-000000000001' and titre = 'Phone number saved'),
  '{"en": {"titre": "Phone number saved", "corps": "Your number is now saved."}}'::jsonb,
  'sans textes, le serveur note la langue du texte écrit'
);

-- ─── L'API ne réécrit pas les textes ────────────────────────────────────────
select set_config('request.jwt.claims', '{"sub": "a0000000-0000-4000-8000-000000000001", "role": "authenticated"}', true);
set local role authenticated;
select throws_ok(
  $$update public.notifications set textes = '{}'::jsonb where destinataire_id = 'a0000000-0000-4000-8000-000000000001'$$,
  'P0001', null,
  'les textes d''une notification ne se modifient pas par l''API'
);
select lives_ok(
  $$update public.notifications set lue_le = now() where destinataire_id = 'a0000000-0000-4000-8000-000000000001'$$,
  'la lecture reste possible'
);
reset role;

select throws_ok(
  $$insert into public.notifications (destinataire_id, type, titre, corps, textes)
    values ('a0000000-0000-4000-8000-000000000001', 'securite', 'x', 'y', jsonb_build_object('fr', repeat('x', 9000)))$$,
  '23514', null,
  'les textes sont bornés'
);

-- ─── Aucune fonction n'écrit une notification sans ses deux langues ─────────
select is(
  (select array_agg(p.proname order by p.proname) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.prosrc ilike '%insert into public.notifications%'
      and p.prosrc not ilike '%textes_notification(%'),
  null,
  'toutes les fonctions qui notifient écrivent le français et l''anglais'
);

select * from finish();
rollback;
