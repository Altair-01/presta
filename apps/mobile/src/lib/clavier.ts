import { useEffect, useState } from 'react';
import { Keyboard, LayoutAnimation, Platform } from 'react-native';

/**
 * Hauteur du clavier sur iOS, 0 quand il est fermé (et toujours 0 sur Android,
 * où KeyboardAvoidingView règle le décalage IME).
 * Sur Android bord à bord, la fenêtre ne rétrécit plus automatiquement :
 * ses vues d'évitement doivent avoir un behavior explicite.
 *
 * Les écrans à barre d'action posent cette hauteur en marge basse, à la place
 * de la zone sûre. KeyboardAvoidingView laissait la barre en partie sous le
 * clavier : son calcul se trompe quand la mise en page change pendant
 * l'ouverture.
 */
export function useHauteurClavier(): number {
  const [hauteur, setHauteur] = useState(0);

  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    const ouvert = Keyboard.addListener('keyboardWillShow', (e) => {
      LayoutAnimation.configureNext(LayoutAnimation.create(e.duration, 'keyboard', 'opacity'));
      setHauteur(e.endCoordinates.height);
    });
    const ferme = Keyboard.addListener('keyboardWillHide', (e) => {
      LayoutAnimation.configureNext(LayoutAnimation.create(e.duration, 'keyboard', 'opacity'));
      setHauteur(0);
    });
    return () => {
      ouvert.remove();
      ferme.remove();
    };
  }, []);

  return hauteur;
}
