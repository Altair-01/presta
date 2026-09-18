/**
 * Catégories de prestations du MVP.
 * (Sera à terme lu depuis Supabase pour permettre l'ajout sans redéploiement,
 * mais figé ici pour le catalogue initial.)
 */
export interface Category {
  key: string;
  label: string;
  hint: string;
}

export const CATEGORIES: Category[] = [
  { key: 'deco', label: 'Décoration', hint: 'Scénographie, fleurs, mobilier' },
  { key: 'mariage', label: 'Mariage', hint: 'Organisation, coordination jour J' },
  { key: 'makeup', label: 'Maquillage', hint: 'Mise en beauté, coiffure' },
  { key: 'photo', label: 'Photo & vidéo', hint: 'Reportage, studio, montage' },
  { key: 'traiteur', label: 'Traiteur', hint: 'Buffets, service, pâtisserie' },
  { key: 'dj', label: 'DJ & animation', hint: 'Sono, animation, sabar' },
  { key: 'salle', label: 'Location de salle', hint: 'Salles, villas, plein air' },
  { key: 'contenu', label: 'Création de contenu', hint: 'Reels, captation, CM' },
];
