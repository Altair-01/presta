-- Données de référence versionnées (contrairement à supabase/seed.sql, qui
-- ne s'exécute qu'en local sur `supabase db reset` : les catégories doivent
-- aussi exister sur les environnements distants, donc elles passent par une
-- migration comme le reste du schéma).
insert into public.categories (key, label, hint, sort_order) values
  ('deco', 'Décoration', 'Scénographie, fleurs, mobilier', 0),
  ('mariage', 'Mariage', 'Organisation, coordination jour J', 1),
  ('makeup', 'Maquillage', 'Mise en beauté, coiffure', 2),
  ('photo', 'Photo & vidéo', 'Reportage, studio, montage', 3),
  ('traiteur', 'Traiteur', 'Buffets, service, pâtisserie', 4),
  ('dj', 'DJ & animation', 'Sono, animation, sabar', 5),
  ('salle', 'Location de salle', 'Salles, villas, plein air', 6),
  ('contenu', 'Création de contenu', 'Reels, captation, CM', 7)
on conflict (key) do update set
  label = excluded.label,
  hint = excluded.hint,
  sort_order = excluded.sort_order;
