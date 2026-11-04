import { useCallback, useEffect, useState } from 'react';
import { AppState, type ViewToken } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import type { Message } from '@presta/types';

type Changement = { viewableItems: ViewToken<Message>[] };

/**
 * Un message reçu n'est lu que dans la partie visible d'un écran au premier plan.
 * Deux seuils, l'un ou l'autre suffit : une bulle vue aux trois cinquièmes (une
 * bulle n'occupe jamais la moitié de l'écran), ou une pièce plus haute que l'écran
 * qui en couvre la moitié.
 */
export function useLectureFil(marquerLus: (ids: readonly string[]) => Promise<void>) {
  const focus = useIsFocused();
  const [actif, setActif] = useState(AppState.currentState === 'active');
  const [parSeuil, setParSeuil] = useState<{ bulle: string[]; ecran: string[] }>({ bulle: [], ecran: [] });
  useEffect(() => {
    const suivi = AppState.addEventListener('change', (etat) => setActif(etat === 'active'));
    return () => suivi.remove();
  }, []);
  const suivre = useCallback((seuil: 'bulle' | 'ecran') => ({ viewableItems }: Changement) => {
    const ids = viewableItems.filter((v) => v.isViewable).map((v) => v.item.id);
    setParSeuil((avant) => avant[seuil].length === ids.length && avant[seuil].every((id, i) => id === ids[i]) ? avant : { ...avant, [seuil]: ids });
  }, []);
  const onViewableItemsChanged = useCallback((changement: Changement) => suivre('bulle')(changement), [suivre]);
  // FlatList refuse qu'elles changent après le premier rendu.
  const [paires] = useState(() => [
    { viewabilityConfig: VISIBILITE_MESSAGES, onViewableItemsChanged },
    { viewabilityConfig: VISIBILITE_PIECES, onViewableItemsChanged: suivre('ecran') },
  ]);
  const [visibles, setVisibles] = useState<string[]>([]);
  useEffect(() => {
    const ids = [...new Set([...parSeuil.bulle, ...parSeuil.ecran])];
    setVisibles((avant) => avant.length === ids.length && avant.every((id, i) => id === ids[i]) ? avant : ids);
  }, [parSeuil]);
  useEffect(() => {
    if (focus && actif && visibles.length) void marquerLus(visibles).catch(() => { /* La prochaine lecture visible pourra réessayer. */ });
  }, [focus, actif, visibles, marquerLus]);
  return { onViewableItemsChanged, viewabilityConfigCallbackPairs: paires, visibles };
}

export const VISIBILITE_MESSAGES = { minimumViewTime: 600, itemVisiblePercentThreshold: 60 };
const VISIBILITE_PIECES = { minimumViewTime: 600, viewAreaCoveragePercentThreshold: 50 };
