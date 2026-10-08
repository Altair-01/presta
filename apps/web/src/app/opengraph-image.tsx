import { imageSite, TAILLE } from '@/lib/images-sociales';

export const size = TAILLE;
export const contentType = 'image/png';
export const alt = 'Presta Konnect';

/** Image de partage par défaut (accueil, services, régions, aide). */
export default function Image() {
  return imageSite('fr');
}
