-- Élargissement des formats vidéo acceptés en pièce jointe.
--
-- La liste initiale (MP4, MOV) décrivait ce que produit un iPhone. Un appareil
-- Android peut livrer du 3GP ou du M4V selon le constructeur et l'application
-- d'appareil photo : le fichier était alors refusé sans que l'expéditeur
-- comprenne pourquoi.
--
-- On s'arrête volontairement là. WebM et Matroska (MKV), courants sur Android
-- pour les captures d'écran et les fichiers téléchargés, ne se lisent pas
-- nativement sur iOS. Les accepter reviendrait à stocker des vidéos qu'un
-- correspondant sur iPhone ne pourrait pas ouvrir : un refus clair à l'envoi
-- vaut mieux qu'une pièce jointe muette à l'arrivée.

update storage.buckets
   set allowed_mime_types = array[
     'image/jpeg', 'image/png', 'image/webp',
     'video/mp4', 'video/quicktime', 'video/x-m4v',
     'video/3gpp', 'video/3gpp2'
   ]
 where id = 'messages';
