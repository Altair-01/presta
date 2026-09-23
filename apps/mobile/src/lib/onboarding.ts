import { useCallback, useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

const CLE = 'presta.onboarding.vu';

/**
 * L'introduction ne se montre qu'une fois. `undefined` tant que le réglage
 * n'est pas relu : on n'affiche rien plutôt que de la faire clignoter.
 */
export function useOnboarding() {
  const [vu, setVu] = useState<boolean | undefined>(undefined);

  useEffect(() => {
    AsyncStorage.getItem(CLE)
      .then((v) => setVu(v === 'oui'))
      .catch(() => setVu(true));
  }, []);

  const marquerVu = useCallback(() => {
    setVu(true);
    AsyncStorage.setItem(CLE, 'oui').catch(() => {});
  }, []);

  return { vu, marquerVu };
}
