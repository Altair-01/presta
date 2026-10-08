import { imageFiche, TAILLE } from '@/lib/images-sociales';

export const size = TAILLE;
export const contentType = 'image/png';
export const alt = 'Presta Konnect';

/** Image de partage d'une fiche : sa photo, son nom, son métier, sa ville et son tarif indicatif. */
export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  return imageFiche((await params).id, 'fr');
}
