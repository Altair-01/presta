-- Overlay EXCLUSIVEMENT destiné à la base de recette neuve.
-- Ne jamais placer ce fichier dans migrations/ ni l'appliquer à la production.
-- Le pilote doit vérifier le projet autorisé avant de l'exécuter.
begin;
create or replace function public.envoyer_expo(destinataire uuid, origine text, titre text, envois jsonb)
returns void language plpgsql security definer set search_path = public
as $$ begin return; end; $$;
revoke all on function public.envoyer_expo(uuid,text,text,jsonb) from public, anon, authenticated;

-- GoTrue considère le message traité ; aucun fournisseur ne reçoit l'e-mail.
create or replace function public.recette_intercepter_email(evenement jsonb)
returns jsonb language plpgsql security definer set search_path = public
as $$ begin return '{}'::jsonb; end; $$;
revoke all on function public.recette_intercepter_email(jsonb) from public, anon, authenticated;
grant execute on function public.recette_intercepter_email(jsonb) to supabase_auth_admin;

-- Les e-mails métier restent inactifs sans clé Resend. Les appareils sont neufs
-- et aucun jeton de production n'est importé. Les rappels métier peuvent alors
-- être testés dans la base, sans livraison de push.
commit;
