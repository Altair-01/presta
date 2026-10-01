import { createContext, useContext, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, type NativeSyntheticEvent, type ViewProps } from 'react-native';
import { requireNativeView, requireOptionalNativeModule } from 'expo';

/**
 * Place prise par les commandes de fenêtre d'iPadOS 26 (les trois points en
 * haut à gauche d'une fenêtre), en points. La marge de sécurité ne les compte
 * pas : une barre placée en haut à gauche se décale de `gauche`, un contenu
 * placé en haut à gauche descend de `haut`. Zéro sur iPhone et sur Android.
 */
export interface CoinFenetre {
  gauche: number;
  haut: number;
}

const AUCUNE: CoinFenetre = { gauche: 0, haut: 0 };
const Contexte = createContext<CoinFenetre>(AUCUNE);

type ProprietesMesure = ViewProps & { onMesure: (evenement: NativeSyntheticEvent<CoinFenetre>) => void };

// Absente d'Expo Go et des builds antérieures : les marges restent nulles.
const Mesure =
  Platform.OS === 'ios' && requireOptionalNativeModule('CoinFenetre')
    ? requireNativeView<ProprietesMesure>('CoinFenetre')
    : null;

export function FournisseurCoinFenetre({ children }: { children: ReactNode }) {
  const [marges, setMarges] = useState(AUCUNE);
  return (
    <Contexte.Provider value={marges}>
      {Mesure ? (
        <Mesure
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
          onMesure={({ nativeEvent }) => setMarges({ gauche: nativeEvent.gauche, haut: nativeEvent.haut })}
        />
      ) : null}
      {children}
    </Contexte.Provider>
  );
}

export function useCoinFenetre(): CoinFenetre {
  return useContext(Contexte);
}
