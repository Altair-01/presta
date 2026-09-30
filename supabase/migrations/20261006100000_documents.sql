-- Documents : des PDF, là où l'on en échange vraiment.
--
-- Jusqu'ici, seules des photos passaient : un registre de commerce scanné, un
-- devis ou un plan en PDF devaient être photographiés à l'écran, et l'équipe
-- recevait des pièces illisibles. On ouvre le PDF à deux endroits :
--   - le dossier de vérification (NINEA, registre, pièce scannée) ;
--   - les pièces jointes des conversations, en troisième nature à côté des
--     photos et des vidéos. Le nom du fichier voyage dans `contenu`, qu'une
--     pièce jointe laissait vide.
-- Les litiges acceptaient déjà le PDF.

-- ---------------------------------------------------------------------------
-- Stockage : le PDF rejoint les formats admis.
-- ---------------------------------------------------------------------------
update storage.buckets
   set allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
 where id = 'verifications';

update storage.buckets
   set allowed_mime_types = array[
     'image/jpeg', 'image/png', 'image/webp',
     'video/mp4', 'video/quicktime', 'video/x-m4v',
     'video/3gpp', 'video/3gpp2',
     'application/pdf'
   ]
 where id = 'messages';

-- ---------------------------------------------------------------------------
-- Messages : une pièce jointe est une photo, une vidéo ou un document.
-- ---------------------------------------------------------------------------
alter table public.messages drop constraint if exists messages_media_type_check;
alter table public.messages add constraint messages_media_type_check
  check (media_type in ('image', 'video', 'document'));

-- ─── Push d'un nouveau message ─────────────────────────────────────────────
-- Seul changement : un document s'annonce « Document », pas « Photo ».
create or replace function public.pousser_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  conv record;
  destinataire uuid;
  expediteur text;
  corps text;
  envois jsonb;
  langue text;
  total bigint;
  reponse text[];
begin
  -- La carte de demande a déjà sa notification.
  if new.type = 'demande' then
    return new;
  end if;

  select c.client_id, p.profil_id as prestataire_profil, p.nom_entreprise
    into conv
    from public.conversations c
    join public.prestataires p on p.id = c.prestataire_id
   where c.id = new.conversation_id;

  if new.auteur_id = conv.client_id then
    destinataire := conv.prestataire_profil;
  else
    destinataire := conv.client_id;
  end if;
  langue := public.langue_de(destinataire);

  if new.auteur_id = conv.client_id then
    select coalesce(nullif(btrim(nom_complet), ''), public.selon_langue(langue, 'Un client', 'A client')) into expediteur
      from public.profils where id = new.auteur_id;
  else
    expediteur := conv.nom_entreprise;
  end if;

  if exists (
    select 1 from public.messages
     where conversation_id = new.conversation_id
       and auteur_id = new.auteur_id
       and lu_le is null
       and id <> new.id
  ) then
    return new;
  end if;

  if new.type = 'proposition' and langue = 'en' then
    select total_fcfa into total from public.propositions where id = new.proposition_id;
  end if;
  reponse := case when langue = 'en' then regexp_match(new.contenu, '^Devis de ([0-9  ]+) FCFA (accepté|refusé)\.$') end;

  corps := case
    when new.type = 'media' and new.media_type = 'video' then public.selon_langue(langue, 'Vidéo', 'Video')
    when new.type = 'media' and new.media_type = 'document' then 'Document'
    when new.type = 'media' then 'Photo'
    when total is not null then 'Quote: ' || public.fcfa_texte(total, 'en')
    when reponse is not null then 'Quote of ' || public.fcfa_texte(regexp_replace(reponse[1], '\D', '', 'g')::bigint, 'en')
      || case when reponse[2] = 'accepté' then ' accepted.' else ' declined.' end
    else left(new.contenu, 140)
  end;

  select jsonb_agg(jsonb_build_object(
           'to', a.jeton,
           'title', expediteur,
           'body', corps,
           'sound', 'default',
           'data', jsonb_build_object(
             'type', 'message',
             'conversation_id', new.conversation_id,
             'reservation_id', new.reservation_id)
         ))
    into envois
    from public.appareils a
   where a.profil_id = destinataire;

  -- Au journal des envois : ni l'expéditeur, ni le texte.
  perform public.envoyer_expo(destinataire, 'message', null, envois);
  return new;
end;
$$;
