-- Double authentification de l'équipe (ANO-010, 07/10/2026).
--
-- Un mot de passe d'équipe volé ou deviné suffisait pour consulter les pièces
-- d'identité et agir sur les comptes. Désormais, toute permission d'équipe
-- exige une session validée par un second facteur (code TOTP d'une
-- application d'authentification) : le jeton porte alors `aal = aal2`.
--
--   - a_la_permission() et is_admin() : faux tant que la session n'est pas
--     aal2 ; toutes les fonctions admin_*, les règles d'accès et le stockage
--     qui s'y appuient suivent d'eux-mêmes ;
--   - admin_moi() dit où en est la personne (`second_facteur` : a_configurer,
--     a_verifier, valide) et ne donne ses permissions qu'une fois validée :
--     l'interface montre l'écran du code au lieu de l'administration.
--
-- Le facteur s'inscrit et se vérifie par Supabase Auth (TOTP, à activer dans
-- Authentication → Multi-Factor). Aucune donnée existante ne change. Retour
-- arrière : redéfinir a_la_permission() et is_admin() sans
-- `second_facteur_valide()` (corps des migrations 20261007160000 et
-- 20261001100000).

/** La session courante a-t-elle été validée par un second facteur ? */
create or replace function public.second_facteur_valide()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2';
$$;
revoke all on function public.second_facteur_valide() from public, anon;
grant execute on function public.second_facteur_valide() to authenticated;

create or replace function public.a_la_permission(permission text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null and public.session_ouverte() and public.second_facteur_valide()
     and public.permission_de(auth.uid(), permission);
$$;

-- Membre de l'équipe (écrans et règles d'avant les permissions) : second
-- facteur exigé de même.
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.second_facteur_valide()
     and exists (select 1 from public.admin_membres where profil_id = auth.uid());
$$;

create or replace function public.admin_moi()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'id', m.profil_id,
    'nom', p.nom_complet,
    'role', m.role_cle,
    'role_libelle', r.libelle,
    'second_facteur',
      case
        when public.second_facteur_valide() then 'valide'
        when exists (select 1 from auth.mfa_factors f
                      where f.user_id = m.profil_id and f.factor_type = 'totp' and f.status = 'verified') then 'a_verifier'
        else 'a_configurer'
      end,
    'permissions',
      case when public.second_facteur_valide()
        then coalesce((select jsonb_agg(rp.permission_cle order by rp.permission_cle)
                         from public.admin_role_permissions rp where rp.role_cle = m.role_cle), '[]'::jsonb)
        else '[]'::jsonb
      end
  )
  from public.admin_membres m
  join public.profils p on p.id = m.profil_id
  join public.admin_roles r on r.cle = m.role_cle
  where m.profil_id = auth.uid();
$$;

-- La liste de l'équipe dit qui a configuré son second facteur.
create or replace function public.admin_equipe()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  perform public.exiger('admins.manage');
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', m.profil_id, 'nom', p.nom_complet, 'email', u.email, 'role', m.role_cle,
             'role_libelle', r.libelle, 'ajoute_par', a.nom_complet, 'ajoute_le', m.created_at,
             'derniere_connexion', u.last_sign_in_at, 'statut', p.statut_compte,
             'second_facteur', exists (select 1 from auth.mfa_factors f
                                        where f.user_id = m.profil_id and f.factor_type = 'totp' and f.status = 'verified'))
             order by r.ordre, p.nom_complet)
      from public.admin_membres m
      join public.profils p on p.id = m.profil_id
      join auth.users u on u.id = m.profil_id
      join public.admin_roles r on r.cle = m.role_cle
      left join public.profils a on a.id = m.ajoute_par), '[]'::jsonb);
end;
$$;

/**
 * Téléphone perdu : un Super Admin (`admins.manage`) retire le second facteur
 * d'un membre, qui en configurera un nouveau. Appelée par la fonction
 * admin-actions (clé de service), qui efface ensuite les facteurs côté
 * authentification ; `echec` consigne un effacement qui n'a pas abouti. Un
 * refus est renvoyé, pas levé, pour rester dans le journal.
 */
create or replace function public.admin_retirer_facteur(acteur uuid, personne uuid, raison text,
                                                        ip text default null, agent text default null,
                                                        echec boolean default false)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  motif text := nullif(left(btrim(coalesce(raison, '')), 1000), '');
begin
  if echec then
    perform public.journaliser('equipe.retirer_facteur', 'profil', personne::text, null, null, motif, 'echec', acteur, ip, agent);
    return jsonb_build_object('resultat', 'echec');
  end if;
  if not public.permission_de(acteur, 'admins.manage') then
    perform public.journaliser('equipe.retirer_facteur', 'profil', personne::text, null, null, motif, 'refus', acteur, ip, agent);
    return jsonb_build_object('erreur', 'permission_refusee');
  end if;
  if not exists (select 1 from public.admin_membres where profil_id = personne) then
    return jsonb_build_object('erreur', 'introuvable');
  end if;
  if personne = acteur then
    return jsonb_build_object('erreur', 'soi_meme');
  end if;
  if motif is null or char_length(motif) < 5 then
    return jsonb_build_object('erreur', 'raison_requise');
  end if;
  perform public.journaliser('equipe.retirer_facteur', 'profil', personne::text, null, null, motif, 'succes', acteur, ip, agent);
  return jsonb_build_object('resultat', 'ok');
end;
$$;
revoke all on function public.admin_retirer_facteur(uuid, uuid, text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.admin_retirer_facteur(uuid, uuid, text, text, text, boolean) to service_role;
