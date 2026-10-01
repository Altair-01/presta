import { SafeAreaProvider } from 'react-native-safe-area-context';
import { RootNavigator } from './src/navigation/RootNavigator';
import { CacheApercu } from './src/components/CacheApercu';
import { FournisseurCoinFenetre } from './modules/coin-fenetre';

export default function App() {
  return (
    <SafeAreaProvider>
      <FournisseurCoinFenetre>
        <RootNavigator />
        <CacheApercu />
      </FournisseurCoinFenetre>
    </SafeAreaProvider>
  );
}
