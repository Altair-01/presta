import { SafeAreaProvider } from 'react-native-safe-area-context';
import { RootNavigator } from './src/navigation/RootNavigator';
import { CacheApercu } from './src/components/CacheApercu';

export default function App() {
  return (
    <SafeAreaProvider>
      <RootNavigator />
      <CacheApercu />
    </SafeAreaProvider>
  );
}
