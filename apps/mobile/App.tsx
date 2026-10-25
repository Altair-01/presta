import { SafeAreaProvider } from 'react-native-safe-area-context';
import {
  useFonts,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
  Inter_800ExtraBold,
} from '@expo-google-fonts/inter';
import { RootNavigator } from './src/navigation/RootNavigator';
import { CacheApercu } from './src/components/CacheApercu';
import { FiletErreur } from './src/components/FiletErreur';
import { FournisseurCoinFenetre } from './modules/coin-fenetre';

export default function App() {
  // Inter est embarquée dans l'appli (charte « Orange ») : le chargement est local et
  // quasi immédiat ; on attend qu'il soit fait pour ne jamais afficher la police système.
  const [policesPretes] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    Inter_800ExtraBold,
  });
  if (!policesPretes) return null;

  return (
    <SafeAreaProvider>
      <FournisseurCoinFenetre>
        <FiletErreur>
          <RootNavigator />
        </FiletErreur>
        <CacheApercu />
      </FournisseurCoinFenetre>
    </SafeAreaProvider>
  );
}
