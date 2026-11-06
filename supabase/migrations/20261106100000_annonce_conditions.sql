-- Annonce d'une nouvelle version des textes juridiques aux comptes existants (06/11/2026,
-- docs/legal/annonce-0.5.md).
--
-- Trois choses distinctes, jamais confondues :
--   * l'annonce PRÉSENTÉE à une personne (première fois qu'elle l'a eue sous les yeux) ;
--   * l'annonce FERMÉE par elle (elle l'a refermée : ce n'est pas une acceptation) ;
--   * les conditions ACCEPTÉES (profils.conditions_version, posé à l'inscription) :
--     rien ici ne les lit pour les modifier, rien ne les écrit.
--
-- Rien n'est envoyé par cette migration : l'annonce 0.5 est créée en brouillon
-- (publiee_le nul). La publier (admin_publier_annonce_conditions, Super Admin) écrit une
-- notification par compte concerné, sans push ni e-mail. La date d'effet pour les comptes
-- existants reste nulle tant que l'avocat ne l'a pas arbitrée (date fixe, ou délai compté
-- depuis la première présentation) ; sans elle, la publication est refusée (CGU, article 2).

-- ─── Annonces ──────────────────────────────────────────────────────────────
create table public.annonces_conditions (
  version text primary key check (version ~ '^[0-9]+\.[0-9]+$'),
  date_version date not null,
  titre_fr text not null check (char_length(titre_fr) between 1 and 120),
  titre_en text not null check (char_length(titre_en) between 1 and 120),
  corps_fr text not null check (char_length(corps_fr) between 1 and 1500),
  corps_en text not null check (char_length(corps_en) between 1 and 1500),
  -- Début de l'information : nul = brouillon, rien n'est montré.
  publiee_le timestamptz,
  -- Arbitrage juridique : une date fixe, ou un délai compté depuis la première présentation.
  date_effet date,
  delai_jours integer check (delai_jours between 0 and 90),
  -- Notifications écrites à la publication de cette version (suivi ; posé par le serveur).
  notifiees integer,
  created_at timestamptz not null default now()
);
alter table public.annonces_conditions enable row level security;
-- Aucune lecture ni écriture directe par l'API : tout passe par les fonctions ci-dessous.
revoke all on public.annonces_conditions from anon, authenticated;
grant all on public.annonces_conditions to service_role;

-- ─── Présentations et fermetures (une ligne par personne et par version) ───
create table public.annonces_presentations (
  profil_id uuid not null references public.profils (id) on delete cascade,
  version text not null references public.annonces_conditions (version) on delete restrict,
  presentee_le timestamptz not null default now(),
  canal_presentation text not null check (canal_presentation in ('site', 'application')),
  build_presentation text check (char_length(build_presentation) <= 20),
  fermee_le timestamptz,
  canal_fermeture text check (canal_fermeture in ('site', 'application')),
  primary key (profil_id, version),
  check ((fermee_le is null) = (canal_fermeture is null)),
  check (fermee_le is null or fermee_le >= presentee_le)
);
alter table public.annonces_presentations enable row level security;
create policy annonces_presentations_lecture on public.annonces_presentations
  for select to authenticated using (profil_id = (select auth.uid()));
revoke all on public.annonces_presentations from anon, authenticated;
grant select on public.annonces_presentations to authenticated;
grant all on public.annonces_presentations to service_role;

-- ─── Notification de l'annonce : un type de plus, sans push ────────────────
alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('nouvelle_demande', 'reservation_confirmee', 'reservation_refusee', 'demande_sans_reponse',
                  'prestation_terminee', 'reservation_annulee', 'litige', 'rappel', 'prestation_declaree',
                  'validation_rappel', 'securite', 'report', 'demande_expiree', 'annonce'));

-- Reprise de envoyer_push (20261009140000) : une annonce reste dans l'écran Notifications, elle
-- ne part pas sur les téléphones (pas d'envoi groupé ; un push ne prouve pas l'information).
create or replace function public.envoyer_push()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  messages jsonb;
begin
  if new.type = 'annonce' then
    return new;
  end if;
  -- Toujours consultable dans l'application ; sur le téléphone, si souhaité.
  if not public.push_souhaite(new.destinataire_id, public.categorie_notification(new.type)) then
    return new;
  end if;
  select jsonb_agg(jsonb_build_object(
           'to', a.jeton,
           'title', new.titre,
           'body', new.corps,
           'sound', 'default',
           -- Lu par l'application au toucher, pour ouvrir le bon écran.
           'data', jsonb_build_object('type', new.type, 'reservation_id', new.reservation_id)
         ))
    into messages
    from public.appareils a
   where a.profil_id = new.destinataire_id
     and public.appareil_actif(a.session_id);
  -- Sans appareil, la notification reste consultable dans l'app, c'est tout.
  perform public.envoyer_expo(new.destinataire_id, 'notification', new.titre, messages);
  return new;
end;
$$;

-- ─── Qui est concerné ──────────────────────────────────────────────────────
-- Un compte dont la version déclarée n'est pas celle de l'annonce (inscrit avant, ou depuis une
-- build ancienne qui déclare encore la version précédente). Lecture seule de profils.
create or replace function public.annonce_concerne(personne uuid, v text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profils p
     where p.id = personne
       and p.conditions_version is distinct from v
  );
$$;
revoke all on function public.annonce_concerne(uuid, text) from public, anon, authenticated;

-- ─── Date d'effet d'un compte ──────────────────────────────────────────────
-- La date fixe arbitrée ; sinon le jour (à Dakar) de la première présentation **enregistrée**,
-- plus le délai ; sinon nulle. Tant que la présentation n'est pas enregistrée, un délai relatif ne
-- donne aucune date : les écrans annoncent le délai, jamais une date calendaire supposée (une
-- annonce chargée avant minuit et vue après aurait affiché la veille ; revue du 06/11/2026).
create or replace function public.annonce_date_effet(date_fixe date, delai integer, presentee timestamptz)
returns date
language sql
immutable
set timezone = 'Africa/Dakar'
as $$
  select coalesce(date_fixe,
                  case when delai is not null and presentee is not null
                       then (presentee at time zone 'Africa/Dakar')::date + delai end);
$$;
revoke all on function public.annonce_date_effet(date, integer, timestamptz) from public, anon, authenticated;

-- ─── Ce que voit la personne connectée ─────────────────────────────────────
-- La dernière annonce publiée qui la concerne et qu'elle n'a pas fermée. date_effet : voir
-- annonce_date_effet ; delai_jours : le délai relatif, que les écrans annoncent tant que la
-- présentation n'est pas enregistrée (date_effet nulle).
create or replace function public.mon_annonce_conditions()
returns table (
  version text, date_version date, titre_fr text, titre_en text, corps_fr text, corps_en text,
  date_effet date, presentee_le timestamptz, delai_jours integer
)
language sql
stable
security definer
set search_path = public
set timezone = 'Africa/Dakar'
as $$
  select a.version, a.date_version, a.titre_fr, a.titre_en, a.corps_fr, a.corps_en,
         public.annonce_date_effet(a.date_effet, a.delai_jours, p.presentee_le),
         p.presentee_le,
         case when a.date_effet is null then a.delai_jours end
    from public.annonces_conditions a
    left join public.annonces_presentations p
      on p.version = a.version and p.profil_id = (select auth.uid())
   where (select auth.uid()) is not null
     and a.publiee_le is not null
     and a.publiee_le <= now()
     and public.annonce_concerne((select auth.uid()), a.version)
     and p.fermee_le is null
   order by a.publiee_le desc
   limit 1;
$$;
revoke all on function public.mon_annonce_conditions() from public, anon;
grant execute on function public.mon_annonce_conditions() to authenticated;

-- Présentée (la première fois compte, une seule fois, tous appareils confondus) ou fermée.
-- Rejouable sans effet. N'écrit rien d'autre que annonces_presentations. Rend la date d'effet du
-- compte, calculée sur la présentation enregistrée : les écrans l'affichent telle quelle.
create or replace function public.noter_annonce_conditions(v text, evenement text, canal text, pour uuid,
                                                           build text default null)
returns date
language plpgsql
volatile
security definer
set search_path = public
set timezone = 'Africa/Dakar'
as $$
declare
  moi uuid := auth.uid();
  resultat date;
begin
  if moi is null then
    raise exception 'connexion requise' using errcode = '42501';
  end if;
  -- La note porte le compte qui a vu l'annonce : envoyée après un changement de compte (file
  -- hors ligne, réponse tardive), elle ne s'inscrit jamais au nom d'un autre.
  if pour is distinct from moi then
    raise exception 'annonce : autre compte' using errcode = '22023', hint = 'annonce_autre_compte';
  end if;
  if evenement not in ('presentee', 'fermee') or canal not in ('site', 'application')
     or char_length(coalesce(build, '')) > 20 then
    raise exception 'annonce : paramètres invalides' using errcode = '22023', hint = 'annonce_invalide';
  end if;
  if not exists (select 1 from public.annonces_conditions a
                  where a.version = v and a.publiee_le is not null and a.publiee_le <= now())
     or not public.annonce_concerne(moi, v) then
    raise exception 'annonce introuvable' using errcode = 'P0002', hint = 'annonce_inconnue';
  end if;
  insert into public.annonces_presentations (profil_id, version, canal_presentation, build_presentation)
  values (moi, v, canal, nullif(build, ''))
  on conflict (profil_id, version) do nothing;
  if evenement = 'fermee' then
    update public.annonces_presentations
       set fermee_le = now(), canal_fermeture = canal
     where profil_id = moi and version = v and fermee_le is null;
  end if;
  select public.annonce_date_effet(a.date_effet, a.delai_jours, p.presentee_le) into resultat
    from public.annonces_conditions a
    join public.annonces_presentations p on p.version = a.version and p.profil_id = moi
   where a.version = v;
  return resultat;
end;
$$;
revoke all on function public.noter_annonce_conditions(text, text, text, uuid, text) from public, anon;
grant execute on function public.noter_annonce_conditions(text, text, text, uuid, text) to authenticated;

-- ─── Équipe ────────────────────────────────────────────────────────────────
-- Publication : début de l'information. Écrit une notification par compte concerné (langue du
-- destinataire), sans push ni e-mail. Rejouable : ne réécrit ni la date ni les notifications.
create or replace function public.admin_publier_annonce_conditions(v text, raison text)
returns integer
language plpgsql
volatile
security definer
set search_path = public
as $$
declare
  a public.annonces_conditions;
  n integer := 0;
begin
  perform public.exiger('settings.write');
  if char_length(coalesce(trim(raison), '')) < 3 then
    raise exception 'raison requise' using errcode = '22023', hint = 'raison_requise';
  end if;
  select * into a from public.annonces_conditions where version = v for update;
  if not found then
    raise exception 'annonce introuvable' using errcode = 'P0002', hint = 'annonce_inconnue';
  end if;
  -- CGU, article 2 : l'information indique la date d'entrée en vigueur. Sans arbitrage de
  -- l'avocat (date fixe ou délai), l'annonce reste en brouillon.
  if a.publiee_le is null and a.date_effet is null and a.delai_jours is null then
    raise exception 'date d''effet non arbitrée' using errcode = '22023', hint = 'annonce_sans_date';
  end if;
  if a.publiee_le is null then
    update public.annonces_conditions set publiee_le = now() where version = v;
    insert into public.notifications (destinataire_id, type, titre, corps)
    select p.id, 'annonce',
           public.selon_langue(public.langue_de(p.id), a.titre_fr, a.titre_en),
           public.selon_langue(public.langue_de(p.id),
             -- Une build ancienne n'ouvre rien au toucher : le texte dit où trouver les textes.
             'La version ' || v || ' des conditions d''utilisation et de la politique de confidentialité est en ligne. Vous la trouvez dans Profil, rubrique Aide, ou en bas des pages du site.',
             'Version ' || v || ' of the terms of use and privacy policy is online. You can find it under Profile, Help, or at the bottom of the website pages.')
      from public.profils p
     where public.annonce_concerne(p.id, v);
    get diagnostics n = row_count;
    update public.annonces_conditions set notifiees = n where version = v;
  end if;
  perform public.journaliser('annonce.publier', 'annonces_conditions', v, null,
                             jsonb_build_object('notifications', n), raison);
  return n;
end;
$$;
revoke all on function public.admin_publier_annonce_conditions(text, text) from public, anon;
grant execute on function public.admin_publier_annonce_conditions(text, text) to authenticated;

-- Suivi : des nombres, aucune donnée personnelle.
create or replace function public.admin_annonce_conditions_suivi(v text)
returns table (concernes bigint, notifies bigint, presentes bigint, fermes bigint, par_le_site bigint,
               par_l_application bigint)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  perform public.exiger('settings.read');
  return query
  select count(*) filter (where public.annonce_concerne(p.id, v)),
         -- Écrites à la publication de cette version, pas toute notification « annonce ».
         coalesce((select a.notifiees from public.annonces_conditions a where a.version = v), 0)::bigint,
         count(ap.profil_id),
         count(ap.fermee_le),
         count(*) filter (where ap.canal_presentation = 'site'),
         count(*) filter (where ap.canal_presentation = 'application')
    from public.profils p
    left join public.annonces_presentations ap on ap.profil_id = p.id and ap.version = v;
end;
$$;
revoke all on function public.admin_annonce_conditions_suivi(text) from public, anon;
grant execute on function public.admin_annonce_conditions_suivi(text) to authenticated;

-- ─── Annonce 0.5, en brouillon (texte à valider par l'éditrice) ────────────
insert into public.annonces_conditions (version, date_version, titre_fr, titre_en, corps_fr, corps_en)
values (
  '0.5', date '2026-11-05',
  'Nos conditions évoluent',
  'Our terms are changing',
  'Une nouvelle version (0.5) des conditions d''utilisation et de la politique de confidentialité est en ligne. Elle précise nos hébergeurs, la protection de votre adresse avant confirmation et le détail des cookies. Aucun paiement ne passe par la plateforme. Vous n''avez rien à faire : continuer à utiliser Presta Konnect après la date d''entrée en vigueur vaut application de cette version. Si vous ne l''acceptez pas, vous pouvez supprimer votre compte.',
  'A new version (0.5) of the terms of use and privacy policy is online. It specifies our hosting providers, how your address is protected before confirmation, and the cookie details. No payment goes through the platform. You have nothing to do: continuing to use Presta Konnect after the effective date means this version applies. If you do not accept it, you can delete your account.'
);
