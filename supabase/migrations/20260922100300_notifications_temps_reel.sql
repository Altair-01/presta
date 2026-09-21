-- Les notifications arrivent en direct (pastille de la cloche) : même
-- diffusion que les messages, filtrée par les policies RLS du destinataire.
alter publication supabase_realtime add table public.notifications;
