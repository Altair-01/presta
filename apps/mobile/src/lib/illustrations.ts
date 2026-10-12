import type { NomIcone } from '../components/Icone';

/**
 * Visuel d'une famille de métiers, par son slug (`categories.slug`, stable).
 *
 * Le handoff « 2a Orange » prévoit une illustration par famille (`cat-evenements.png`…,
 * voir `ILLUSTRATIONS.md`) ; tant qu'elles ne sont pas livrées, une icône en tient lieu.
 * Le catalogue reste de la donnée : une famille inconnue prend le visuel de repli.
 */
const parSlug: Record<string, NomIcone> = {
  'evenementiel-mariage': 'sparkles-outline',
  'photo-video': 'camera-outline',
  'beaute-bien-etre': 'flower-outline',
  'mode-couture': 'shirt-outline',
  'maison-depannage': 'hammer-outline',
  'services-a-domicile': 'home-outline',
  'auto-transport': 'car-outline',
  'cours-services-pros': 'school-outline',
};

export function iconeFamille(slug: string | null | undefined): NomIcone {
  return (slug && parSlug[slug]) || 'grid-outline';
}
