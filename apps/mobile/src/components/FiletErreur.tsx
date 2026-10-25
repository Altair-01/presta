import { Component, type ErrorInfo, type ReactNode } from 'react';
import { View } from 'react-native';
import { Etat } from './Etat';
import { useTheme } from '../theme';
import { t } from '../lib/langue';
import { remonterErreur } from '../lib/remontee';

/**
 * Filet de l'application (25/10/2026) : une erreur pendant l'affichage d'un écran ne ferme plus
 * l'appli. La personne voit un message et peut réessayer ; l'erreur, avec l'arbre des composants,
 * part à la Supervision (`remonterErreur`). En développement, l'écran rouge de React Native
 * s'affiche toujours par-dessus.
 */
export class FiletErreur extends Component<{ children: ReactNode }, { erreur: boolean }> {
  state = { erreur: false };

  static getDerivedStateFromError() {
    return { erreur: true };
  }

  componentDidCatch(erreur: Error, info: ErrorInfo) {
    if (erreur instanceof Error && info.componentStack) erreur.stack = `${erreur.stack ?? ''}\n${info.componentStack}`;
    remonterErreur(erreur, 'affichage');
  }

  render() {
    if (!this.state.erreur) return this.props.children;
    return <Repli reessayer={() => this.setState({ erreur: false })} />;
  }
}

function Repli({ reessayer }: { reessayer: () => void }) {
  const { c } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: c.fond }}>
      <Etat
        icone="alert-circle-outline"
        titre={t('Cet écran n’a pas pu s’afficher.')}
        explication={t('L’équipe a été prévenue. Réessayez ; si le problème continue, fermez puis rouvrez l’application.')}
        action={{ label: t('Réessayer'), onPress: reessayer }}
      />
    </View>
  );
}
