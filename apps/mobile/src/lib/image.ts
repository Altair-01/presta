import { ActionSheetIOS, Alert, Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { File } from 'expo-file-system';
import { t } from './langue';
import { permissionRefusee } from './deconnexion';

/** Au-delà, on ne gagne rien à l'écran et on paie la bande passante. */
const COTE_MAX = 2000;

export type SourceImage = 'appareil' | 'galerie';

/**
 * Ramène une photo au JPEG, entière : seul son plus grand côté est borné, et
 * une petite image garde sa taille. Rien n'est jamais recadré. Les iPhone
 * produisent du HEIC par défaut : ni notre stockage ni la plupart des
 * navigateurs n'en veulent, et une photo d'appareil pèse plusieurs
 * méga-octets pour rien sur une connexion mobile.
 */
export async function normaliserImage(uri: string, cote = COTE_MAX, compression = 0.8): Promise<{ octets: Uint8Array; type: string }> {
  const brute = await ImageManipulator.manipulate(uri).renderAsync();
  const echelle = Math.min(1, cote / Math.max(brute.width, brute.height));
  const image =
    echelle < 1
      ? await ImageManipulator.manipulate(brute)
          .resize({ width: Math.round(brute.width * echelle), height: Math.round(brute.height * echelle) })
          .renderAsync()
      : brute;
  try {
    const rendu = await image.saveAsync({ format: SaveFormat.JPEG, compress: compression });
    const octets = await new File(rendu.uri).bytes();
    return { octets, type: 'image/jpeg' };
  } finally {
    image.release();
    if (image !== brute) brute.release();
  }
}

/**
 * Photos prises sur le moment ou choisies dans la galerie, telles quelles :
 * aucun recadrage imposé (photo de profil et bannière passent ensuite par `Recadrage`). Jusqu'à `max` à la fois depuis la galerie.
 * Renvoie une liste vide si la personne renonce ou refuse l'accès — ce n'est
 * pas une erreur, on ne dérange pas avec un message.
 */
export async function choisirImages(source: SourceImage, max = 1): Promise<string[]> {
  if (source === 'appareil') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      permissionRefusee('appareil');
      return [];
    }
    const resultat = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 });
    return resultat.canceled ? [] : [resultat.assets[0].uri];
  }

  const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    permissionRefusee('photos');
    return [];
  }
  const resultat = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 1,
    allowsMultipleSelection: max > 1,
    selectionLimit: max,
    orderedSelection: true,
  });
  // Les anciens Android ignorent la limite : on la tient ici.
  return resultat.canceled ? [] : resultat.assets.slice(0, max).map((a) => a.uri);
}

export type Choix<T extends string> = { valeur: T; libelle: string };

/**
 * Petite feuille de choix native : feuille d'actions sur iOS, boîte de
 * dialogue sur Android. Renvoie `null` si la personne renonce. Trois choix au
 * plus : une boîte de dialogue Android n'a que trois boutons, et au-delà de
 * deux choix « Annuler » cède sa place (toucher à côté referme la boîte).
 */
export function demanderChoix<T extends string>(titre: string, choix: Choix<T>[]): Promise<T | null> {
  return new Promise((resoudre) => {
    if (Platform.OS === 'ios') {
      ActionSheetIOS.showActionSheetWithOptions(
        { title: titre, options: [...choix.map((c) => c.libelle), t('Annuler')], cancelButtonIndex: choix.length },
        (i) => resoudre(i < choix.length ? choix[i].valeur : null),
      );
      return;
    }
    const boutons = choix.map((c) => ({ text: c.libelle, onPress: () => resoudre(c.valeur) }));
    Alert.alert(
      titre,
      undefined,
      choix.length < 3 ? [...boutons, { text: t('Annuler'), style: 'cancel' as const, onPress: () => resoudre(null) }] : boutons,
      { cancelable: true, onDismiss: () => resoudre(null) },
    );
  });
}

/** « Prendre une photo » ou « Choisir dans la galerie ». */
export function demanderSourceImage(titre: string): Promise<SourceImage | null> {
  return demanderChoix<SourceImage>(titre, [
    { valeur: 'appareil', libelle: t('Prendre une photo') },
    { valeur: 'galerie', libelle: t('Choisir dans la galerie') },
  ]);
}

/** Zone à garder, en pixels de l'image d'origine. */
export type Cadre = { originX: number; originY: number; width: number; height: number };

/**
 * Photo de profil et bannière (15/10/2026) : la seule exception à « rien n'est recadré ».
 * Découpe la zone choisie dans l'écran de recadrage ; `normaliserImage` borne ensuite la taille.
 */
export async function recadrer(uri: string, cadre: Cadre): Promise<string> {
  const image = await ImageManipulator.manipulate(uri).crop(cadre).renderAsync();
  try {
    return (await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.95 })).uri;
  } finally {
    image.release();
  }
}

/** Dimensions de l'image telle qu'elle s'affiche (orientation appliquée), celles du recadrage. */
export async function dimensions(uri: string): Promise<{ width: number; height: number }> {
  const image = await ImageManipulator.manipulate(uri).renderAsync();
  try {
    return { width: image.width, height: image.height };
  } finally {
    image.release();
  }
}
