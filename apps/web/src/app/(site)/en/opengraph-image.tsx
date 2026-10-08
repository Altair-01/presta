import { imageSite, TAILLE } from '@/lib/images-sociales';

export const size = TAILLE;
export const contentType = 'image/png';
export const alt = 'Presta Konnect';

/** Image de partage des pages anglaises. */
export default function Image() {
  return imageSite('en');
}
