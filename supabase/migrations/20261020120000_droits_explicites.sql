-- Droits d'accès explicites sur chaque table, vue et séquence de `public` (20/10/2026).
--
-- Supabase n'accordera plus d'office, à partir du 30/10/2026, les droits de l'API (anon,
-- authenticated, service_role) sur une table créée dans `public` : nouveaux projets, branches,
-- `supabase db reset` en local, et donc la CI. Nos migrations s'appuyaient en partie sur ces droits
-- accordés d'office (surtout pour service_role, dont se servent les fonctions serveur), et la base
-- locale en recevait davantage que la production (écriture complète pour authenticated).
--
-- Cette migration fixe pour chaque objet exactement les droits relevés en production le
-- 20/10/2026 : on retire tout, puis on accorde. En production, elle ne change rien ; en local,
-- elle aligne la base sur la production ; dans une base recréée après le 30/10, elle redonne les
-- bons droits. Les règles d'accès (RLS) restent le contrôle principal.
--
-- Règle pour toute table nouvelle : ses `grant` (anon, authenticated, service_role, selon ce qu'il
-- faut) dans la migration même qui la crée (CLAUDE.md).

revoke all on public.admin_membres from anon, authenticated, service_role;
grant delete, insert, references, select, trigger, truncate, update on public.admin_membres to service_role;

revoke all on public.admin_permissions from anon, authenticated, service_role;
grant delete, insert, references, select, trigger, truncate, update on public.admin_permissions to service_role;

revoke all on public.admin_role_permissions from anon, authenticated, service_role;
grant delete, insert, references, select, trigger, truncate, update on public.admin_role_permissions to service_role;

revoke all on public.admin_roles from anon, authenticated, service_role;
grant delete, insert, references, select, trigger, truncate, update on public.admin_roles to service_role;

revoke all on public.alertes_supervision from anon, authenticated, service_role;
grant delete, insert, references, select, trigger, truncate, update on public.alertes_supervision to service_role;

revoke all on public.appareils from anon, authenticated, service_role;
grant delete, insert, select, update on public.appareils to authenticated;
grant delete, insert, references, select, trigger, truncate, update on public.appareils to service_role;

revoke all on public.avis from anon, authenticated, service_role;
grant select on public.avis to anon;
grant delete, insert, select, update on public.avis to authenticated;
grant delete, insert, references, select, trigger, truncate, update on public.avis to service_role;

revoke all on public.blocages from anon, authenticated, service_role;
grant delete, insert, select on public.blocages to authenticated;
grant delete, insert, references, select, trigger, truncate, update on public.blocages to service_role;

revoke all on public.categories from anon, authenticated, service_role;
grant select on public.categories to anon;
grant select on public.categories to authenticated;
grant delete, insert, references, select, trigger, truncate, update on public.categories to service_role;

revoke all on public.clotures from anon, authenticated, service_role;
grant delete, insert, references, select, trigger, truncate, update on public.clotures to service_role;

revoke all on public.conversations from anon, authenticated, service_role;
grant select on public.conversations to authenticated;
grant delete, insert, references, select, trigger, truncate, update on public.conversations to service_role;

revoke all on public.coordonnees_masquees from anon, authenticated, service_role;
grant delete, insert, references, select, trigger, truncate, update on public.coordonnees_masquees to service_role;

revoke all on public.demandes_donnees from anon, authenticated, service_role;
grant delete, insert, references, select, trigger, truncate, update on public.demandes_donnees to service_role;

revoke all on public.disponibilites from anon, authenticated, service_role;
grant select on public.disponibilites to anon;
grant delete, insert, select, update on public.disponibilites to authenticated;
grant delete, insert, references, select, trigger, truncate, update on public.disponibilites to service_role;

revoke all on public.disponibilites_hebdo from anon, authenticated, service_role;
grant select on public.disponibilites_hebdo to anon;
grant delete, insert, select, update on public.disponibilites_hebdo to authenticated;
grant delete, insert, references, select, trigger, truncate, update on public.disponibilites_hebdo to service_role;

revoke all on public.envois_email from anon, authenticated, service_role;
grant delete, insert, references, select, trigger, truncate, update on public.envois_email to service_role;

revoke all on public.envois_push from anon, authenticated, service_role;
grant delete, insert, references, select, trigger, truncate, update on public.envois_push to service_role;

revoke all on public.erreurs_applicatives from anon, authenticated, service_role;
grant delete, insert, references, select, trigger, truncate, update on public.erreurs_applicatives to service_role;

revoke all on public.evenements_reservation from anon, authenticated, service_role;
grant delete, insert, references, select, trigger, truncate, update on public.evenements_reservation to service_role;

revoke all on public.favoris from anon, authenticated, service_role;
grant delete, insert, select on public.favoris to authenticated;
grant delete, insert, references, select, trigger, truncate, update on public.favoris to service_role;

revoke all on public.fichiers_a_effacer from anon, authenticated, service_role;
grant delete, insert, references, select, trigger, truncate, update on public.fichiers_a_effacer to service_role;

revoke all on public.historique_telephone from anon, authenticated, service_role;
grant select on public.historique_telephone to authenticated;
grant delete, insert, references, select, trigger, truncate, update on public.historique_telephone to service_role;

revoke all on public.journal_admin from anon, authenticated, service_role;
grant delete, insert, references, select, trigger, truncate, update on public.journal_admin to service_role;

revoke all on public.langues_profils from anon, authenticated, service_role;
grant delete, insert, references, select, trigger, truncate, update on public.langues_profils to service_role;

revoke all on public.litige_messages from anon, authenticated, service_role;
grant delete, insert, references, select, trigger, truncate, update on public.litige_messages to service_role;

revoke all on public.litiges from anon, authenticated, service_role;
grant delete, insert, references, select, trigger, truncate, update on public.litiges to service_role;

revoke all on public.messages from anon, authenticated, service_role;
grant insert, select, update on public.messages to authenticated;
grant delete, insert, references, select, trigger, truncate, update on public.messages to service_role;

revoke all on public.notifications from anon, authenticated, service_role;
grant select, update on public.notifications to authenticated;
grant delete, insert, references, select, trigger, truncate, update on public.notifications to service_role;

revoke all on public.parametres from anon, authenticated, service_role;
grant delete, insert, references, select, trigger, truncate, update on public.parametres to service_role;

revoke all on public.pieces_verification from anon, authenticated, service_role;
grant delete, insert, select on public.pieces_verification to authenticated;
grant delete, insert, references, select, trigger, truncate, update on public.pieces_verification to service_role;

revoke all on public.preferences_notifications from anon, authenticated, service_role;
grant insert, select, update on public.preferences_notifications to authenticated;
grant delete, insert, references, select, trigger, truncate, update on public.preferences_notifications to service_role;

revoke all on public.prestataires from anon, authenticated, service_role;
grant select on public.prestataires to anon;
grant delete, insert, select, update on public.prestataires to authenticated;
grant delete, insert, references, select, trigger, truncate, update on public.prestataires to service_role;

revoke all on public.prestataires_entreprise from anon, authenticated, service_role;
grant delete, insert, references, select, trigger, truncate, update on public.prestataires_entreprise to service_role;

revoke all on public.prestataires_stats from anon, authenticated, service_role;
grant select on public.prestataires_stats to anon;
grant select on public.prestataires_stats to authenticated;
grant delete, insert, references, select, trigger, truncate, update on public.prestataires_stats to service_role;

revoke all on public.prestation_options from anon, authenticated, service_role;
grant select on public.prestation_options to anon;
grant delete, insert, select, update on public.prestation_options to authenticated;
grant delete, insert, references, select, trigger, truncate, update on public.prestation_options to service_role;

revoke all on public.prestations from anon, authenticated, service_role;
grant select on public.prestations to anon;
grant delete, insert, select, update on public.prestations to authenticated;
grant delete, insert, references, select, trigger, truncate, update on public.prestations to service_role;

revoke all on public.profils from anon, authenticated, service_role;
grant insert, select, update on public.profils to authenticated;
grant delete, insert, references, select, trigger, truncate, update on public.profils to service_role;

revoke all on public.profils_contact from anon, authenticated, service_role;
grant insert, select, update on public.profils_contact to authenticated;
grant delete, insert, references, select, trigger, truncate, update on public.profils_contact to service_role;

revoke all on public.profils_moderation from anon, authenticated, service_role;
grant delete, insert, references, select, trigger, truncate, update on public.profils_moderation to service_role;

revoke all on public.propositions from anon, authenticated, service_role;
grant select on public.propositions to authenticated;
grant delete, insert, references, select, trigger, truncate, update on public.propositions to service_role;

revoke all on public.regions from anon, authenticated, service_role;
grant select on public.regions to anon;
grant select on public.regions to authenticated;
grant delete, insert, references, select, trigger, truncate, update on public.regions to service_role;

revoke all on public.reservations from anon, authenticated, service_role;
grant insert, select, update on public.reservations to authenticated;
grant delete, insert, references, select, trigger, truncate, update on public.reservations to service_role;

revoke all on public.signalements from anon, authenticated, service_role;
grant delete, insert, references, select, trigger, truncate, update on public.signalements to service_role;

revoke all on public.slugs_prestataires from anon, authenticated, service_role;
grant select on public.slugs_prestataires to anon;
grant select on public.slugs_prestataires to authenticated;
grant delete, insert, references, select, trigger, truncate, update on public.slugs_prestataires to service_role;

revoke all on public.verifications from anon, authenticated, service_role;
grant select on public.verifications to authenticated;
grant delete, insert, references, select, trigger, truncate, update on public.verifications to service_role;

revoke all on public.avis_publics from anon, authenticated, service_role;
grant select on public.avis_publics to anon;
grant select on public.avis_publics to authenticated;
grant delete, insert, references, select, trigger, truncate, update on public.avis_publics to service_role;

revoke all on public.prestataires_notes from anon, authenticated, service_role;
grant select on public.prestataires_notes to anon;
grant select on public.prestataires_notes to authenticated;
grant delete, insert, references, select, trigger, truncate, update on public.prestataires_notes to service_role;

-- Séquences : seule la clé de service s'en sert directement.
revoke all on sequence public.alertes_supervision_id_seq from anon, authenticated, service_role;
grant select, usage on sequence public.alertes_supervision_id_seq to service_role;
revoke all on sequence public.coordonnees_masquees_id_seq from anon, authenticated, service_role;
grant select, usage on sequence public.coordonnees_masquees_id_seq to service_role;
revoke all on sequence public.envois_email_id_seq from anon, authenticated, service_role;
grant select, usage on sequence public.envois_email_id_seq to service_role;
revoke all on sequence public.envois_push_id_seq from anon, authenticated, service_role;
grant select, usage on sequence public.envois_push_id_seq to service_role;
revoke all on sequence public.erreurs_applicatives_id_seq from anon, authenticated, service_role;
grant select, usage on sequence public.erreurs_applicatives_id_seq to service_role;
revoke all on sequence public.evenements_reservation_id_seq from anon, authenticated, service_role;
grant select, usage on sequence public.evenements_reservation_id_seq to service_role;
revoke all on sequence public.fichiers_a_effacer_id_seq from anon, authenticated, service_role;
grant select, usage on sequence public.fichiers_a_effacer_id_seq to service_role;
revoke all on sequence public.historique_telephone_id_seq from anon, authenticated, service_role;
grant select, usage on sequence public.historique_telephone_id_seq to service_role;
revoke all on sequence public.journal_admin_id_seq from anon, authenticated, service_role;
grant select, usage on sequence public.journal_admin_id_seq to service_role;
