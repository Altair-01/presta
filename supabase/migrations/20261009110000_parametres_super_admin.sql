-- Paramètres : modifiables par le seul Super Admin (décision du 07/10/2026).
--
-- Jusqu'ici, le rôle Admin avait toutes les permissions sauf la gestion de
-- l'équipe, donc aussi la modification des paramètres (délais, limites de
-- session…). Il garde leur lecture (`settings.read`) ; `settings.write` ne
-- reste qu'au Super Admin, et une contrainte l'y tient : une migration qui la
-- rendrait à un autre rôle échouerait.
--
-- Effet sur les données : la ligne « admin → settings.write » de
-- admin_role_permissions est retirée, et la description du rôle Admin le dit.
-- Aucun membre, aucun paramètre, aucune entrée du journal ne change.
-- `admin_modifier_parametre` exige déjà `settings.write` : rien d'autre à faire
-- côté serveur.

delete from public.admin_role_permissions
 where permission_cle = 'settings.write' and role_cle <> 'super_admin';

alter table public.admin_role_permissions
  add constraint parametres_super_admin_seul
  check (permission_cle <> 'settings.write' or role_cle = 'super_admin');

update public.admin_roles
   set description = 'Toutes les permissions, sauf la gestion de l''équipe et la modification des paramètres.'
 where cle = 'admin';
