-- Complète prestataires pour la fiche prestataire (photos, tarif indicatif)
-- prévue dans CLAUDE.md mais absente du schéma initial.
alter table public.prestataires
  add column if not exists photos text[] not null default '{}',
  add column if not exists a_partir_de_fcfa integer
    check (a_partir_de_fcfa is null or a_partir_de_fcfa >= 0);

comment on column public.prestataires.photos is
  'URLs des photos (Supabase Storage) ; l''ordre du tableau = ordre d''affichage.';
comment on column public.prestataires.a_partir_de_fcfa is
  'Tarif indicatif "à partir de", en FCFA — informatif uniquement. Le montant réel d''un acompte est toujours recalculé côté serveur au moment du paiement, jamais lu depuis cette colonne.';
