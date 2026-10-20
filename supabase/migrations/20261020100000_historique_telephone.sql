-- Traçabilité des numéros de portable (20/10/2026).
--
-- Un numéro déclaré sans SMS ne laissait aucune trace : ni historique, ni avertissement. Or il sert
-- à se connecter, et quelqu'un qui aurait la main sur un compte pourrait le remplacer. Désormais :
--   - chaque changement est consigné dans `historique_telephone` (numéros masqués, sans le milieu),
--     lisible par la seule personne concernée ;
--   - la personne reçoit une notification « sécurité » quand son numéro est déclaré, changé ou
--     retiré (un numéro vérifié par SMS prévenait déjà : `auth_telephone_confirme`) ;
--   - l'historique est purgé après `conservation.historique_telephone_mois` (12 mois).

create table if not exists public.historique_telephone (
  id bigint generated always as identity primary key,
  profil_id uuid not null references public.profils (id) on delete cascade,
  cree_le timestamptz not null default now(),
  source text not null check (source in ('inscription', 'declaration', 'sms', 'retrait')),
  ancien text check (char_length(ancien) <= 24),
  nouveau text check (char_length(nouveau) <= 24)
);

comment on table public.historique_telephone is
  'Changements du numéro de portable (masqué) : inscription, déclaration sans SMS, vérification par SMS, retrait.';

create index if not exists historique_telephone_profil_idx on public.historique_telephone (profil_id, cree_le desc);

alter table public.historique_telephone enable row level security;

drop policy if exists "historique_telephone_proprietaire" on public.historique_telephone;
create policy "historique_telephone_proprietaire" on public.historique_telephone
  for select to authenticated
  using (profil_id = auth.uid());

-- Lecture seule : seul le déclencheur écrit.
grant select on public.historique_telephone to authenticated;

/** « +221771234567 » → « +2217•••••67 » : assez pour reconnaître son numéro, pas pour le lire. */
create or replace function public.numero_masque(numero text)
returns text
language sql
immutable
set search_path = public
as $$
  select case
           when numero is null then null
           when char_length(numero) <= 6 then '•••'
           else left(numero, 5) || repeat('•', char_length(numero) - 7) || right(numero, 2)
         end;
$$;
revoke all on function public.numero_masque(text) from public, anon, authenticated;

create or replace function public.profils_contact_historique()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  ancien text := case when tg_op = 'UPDATE' then old.telephone end;
  source text;
  langue text;
begin
  if new.telephone is not distinct from ancien then
    return new;
  end if;

  source := case
    when new.telephone is null then 'retrait'
    when new.telephone_verifie_le is not null then 'sms'
    -- À l'inscription, la ligne est créée par le serveur d'authentification (handle_new_user), sans
    -- jeton d'utilisateur. (Dans une fonction security definer, current_user est son propriétaire :
    -- c'est le rôle du jeton qui dit d'où vient l'écriture.)
    when tg_op = 'INSERT' and coalesce(auth.role(), '') not in ('authenticated', 'anon') then 'inscription'
    else 'declaration'
  end;

  insert into public.historique_telephone (profil_id, source, ancien, nouveau)
  values (new.profil_id, source, public.numero_masque(ancien), public.numero_masque(new.telephone));

  -- Avertir la personne, sauf à l'inscription (c'est elle qui vient de le donner) et pour un
  -- numéro vérifié par SMS (auth_telephone_confirme a déjà prévenu).
  if source in ('declaration', 'retrait') then
    langue := public.langue_de(new.profil_id);
    insert into public.notifications (destinataire_id, type, titre, corps)
    values (new.profil_id, 'securite',
      case
        when source = 'retrait' then public.selon_langue(langue, 'Numéro de téléphone retiré', 'Phone number removed')
        when ancien is null then public.selon_langue(langue, 'Numéro de téléphone enregistré', 'Phone number saved')
        else public.selon_langue(langue, 'Numéro de téléphone changé', 'Phone number changed')
      end,
      case
        when source = 'retrait' then public.selon_langue(langue,
          'Le numéro ' || public.numero_masque(ancien) || ' a été vérifié par SMS sur un autre compte et retiré du vôtre. Indiquez votre numéro à la prochaine connexion. Si c''est bien le vôtre, écrivez-nous.',
          'The number ' || public.numero_masque(ancien) || ' was verified by text message on another account and removed from yours. Enter your number at your next sign-in. If it is yours, contact us.')
        else public.selon_langue(langue,
          'Votre numéro est désormais ' || public.numero_masque(new.telephone) || '. Il sert aussi à vous connecter. Si ce n''est pas vous, changez votre mot de passe et écrivez-nous.',
          'Your number is now ' || public.numero_masque(new.telephone) || '. It is also used to sign in. If this was not you, change your password and contact us.')
      end);
  end if;
  return new;
end;
$$;
revoke all on function public.profils_contact_historique() from public, anon, authenticated;

drop trigger if exists profils_contact_historique on public.profils_contact;
create trigger profils_contact_historique
  after insert or update of telephone on public.profils_contact
  for each row execute function public.profils_contact_historique();

-- ─── Conservation : 12 mois ───────────────────────────────────────────────────
insert into public.parametres (cle, valeur, libelle, section, minimum, maximum)
values ('conservation.historique_telephone_mois', '12', 'Conservation de l''historique des numéros de téléphone (mois)', 'confidentialite', 1, 60)
on conflict (cle) do nothing;

create or replace function public.purger_donnees_conservees()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  notifications integer;
  signalements integer;
  litiges integer;
  demandes integer;
  historique integer;
  limite_litiges timestamptz := now() - make_interval(years => public.parametre_entier('conservation.litiges_annees', 3));
begin
  delete from public.notifications
   where created_at < now() - make_interval(months => public.parametre_entier('conservation.notifications_mois', 12));
  get diagnostics notifications = row_count;

  delete from public.signalements
   where statut in ('traite', 'rejete')
     and coalesce(traite_le, created_at) < now() - make_interval(years => public.parametre_entier('conservation.signalements_annees', 3));
  get diagnostics signalements = row_count;

  insert into public.fichiers_a_effacer (bucket, chemin)
  select 'litiges', m.piece_chemin
    from public.litige_messages m
    join public.litiges l on l.id = m.litige_id
   where l.statut in ('resolu', 'rejete', 'clos') and coalesce(l.traite_le, l.maj_le, l.created_at) < limite_litiges
     and m.piece_chemin is not null
  on conflict (bucket, chemin) do nothing;
  delete from public.litiges
   where statut in ('resolu', 'rejete', 'clos') and coalesce(traite_le, maj_le, created_at) < limite_litiges;
  get diagnostics litiges = row_count;

  delete from public.demandes_donnees
   where statut in ('traitee', 'refusee')
     and coalesce(traite_le, created_at) < now() - make_interval(years => public.parametre_entier('conservation.demandes_donnees_annees', 3));
  get diagnostics demandes = row_count;

  delete from public.historique_telephone
   where cree_le < now() - make_interval(months => public.parametre_entier('conservation.historique_telephone_mois', 12));
  get diagnostics historique = row_count;

  return jsonb_build_object('notifications', notifications, 'signalements', signalements,
                            'litiges', litiges, 'demandes_donnees', demandes, 'historique_telephone', historique);
end;
$$;
revoke all on function public.purger_donnees_conservees() from public, anon, authenticated;
