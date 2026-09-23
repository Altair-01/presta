import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { File } from 'expo-file-system';

/** Au-delà, on ne gagne rien à l'écran et on paie la bande passante. */
const LARGEUR_MAX = 1600;

/**
 * Ramène une photo au JPEG, redimensionnée. Les iPhone produisent du HEIC par
 * défaut : ni notre stockage ni la plupart des navigateurs n'en veulent, et
 * une photo d'appareil pèse plusieurs méga-octets pour rien sur une connexion
 * mobile.
 */
export async function normaliserImage(uri: string): Promise<{ octets: Uint8Array; type: string }> {
  const contexte = ImageManipulator.manipulate(uri).resize({ width: LARGEUR_MAX });
  const image = await contexte.renderAsync();
  const rendu = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });

  const octets = await new File(rendu.uri).bytes();
  return { octets, type: 'image/jpeg' };
}
