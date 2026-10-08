import { imageFiche, TAILLE } from '@/lib/images-sociales';

export const size = TAILLE;
export const contentType = 'image/png';
export const alt = 'Presta Konnect';

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  return imageFiche((await params).id, 'en');
}
