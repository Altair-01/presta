import { useCallback, useEffect, useState } from 'react';
import { AppState, type ViewToken } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import type { Message } from '@presta/types';

/** Un message reçu n'est lu que dans la partie visible d'un écran au premier plan. */
export function useLectureFil(marquerLus: (ids: readonly string[]) => Promise<void>) {
  const focus = useIsFocused();
  const [actif, setActif] = useState(AppState.currentState === 'active');
  const [visibles, setVisibles] = useState<string[]>([]);
  useEffect(() => {
    const suivi = AppState.addEventListener('change', (etat) => setActif(etat === 'active'));
    return () => suivi.remove();
  }, []);
  const onViewableItemsChanged = useCallback(({ viewableItems }: { viewableItems: ViewToken<Message>[] }) => {
    const ids = viewableItems.filter((v) => v.isViewable).map((v) => v.item.id);
    setVisibles((avant) => avant.length === ids.length && avant.every((id, i) => id === ids[i]) ? avant : ids);
  }, []);
  useEffect(() => {
    if (focus && actif && visibles.length) void marquerLus(visibles).catch(() => { /* La prochaine lecture visible pourra réessayer. */ });
  }, [focus, actif, visibles, marquerLus]);
  return { onViewableItemsChanged, visibles };
}

export const VISIBILITE_MESSAGES = { minimumViewTime: 600, viewAreaCoveragePercentThreshold: 50 };
