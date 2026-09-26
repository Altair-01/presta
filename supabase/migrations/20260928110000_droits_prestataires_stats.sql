-- Correctif de 20260928100000 : sur la base en ligne, une table nouvelle ne
-- reçoit aucun droit par défaut (en local si). La vue prestataires_notes,
-- en security_invoker, lit prestataires_stats avec les droits du visiteur :
-- sans ce droit, les notes des fiches étaient refusées.
-- Lecture seule ; l'écriture reste réservée au déclencheur des avis.
grant select on public.prestataires_stats to anon, authenticated;
