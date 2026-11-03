import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing } from 'react-native';

/** Durées de l'appli : un retour se sent, il ne se regarde pas (sous 200 ms). */
export const DUREE_APPUI = 90;
export const DUREE_APPARITION = 180;
/** Une image chargée plus vite que ça vient du cache : elle s'affiche d'un coup, sans fondu. */
const CHARGEMENT_LENT = 120;

// Dernière valeur connue, partagée : un écran monté après la première lecture part de la bonne
// valeur au lieu de supposer « animations permises » le temps de la requête.
let reduitConnu = false;

/** « Réduire les animations » du téléphone : l'appli s'y tient, tout apparaît alors d'un coup. */
export function useMouvementReduit(): boolean {
  const [reduit, setReduit] = useState(reduitConnu);
  useEffect(() => {
    let actif = true;
    const suivre = (v: boolean) => {
      reduitConnu = v;
      if (actif) setReduit(v);
    };
    AccessibilityInfo.isReduceMotionEnabled().then(suivre);
    const abonnement = AccessibilityInfo.addEventListener('reduceMotionChanged', suivre);
    return () => {
      actif = false;
      abonnement.remove();
    };
  }, []);
  return reduit;
}

/**
 * Enfoncement à l'appui : à brancher sur `onPressIn` et `onPressOut` d'un Pressable.
 * Un appui en cours s'interrompt au relâchement, au démontage, ou quand la réduction
 * des animations s'active : l'échelle revient alors à 1 sans transition.
 */
export function useAppui(echelleAppuyee = 0.98) {
  const reduit = useMouvementReduit();
  const [echelle] = useState(() => new Animated.Value(1));
  const enCours = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => {
    if (reduit) {
      enCours.current?.stop();
      echelle.setValue(1);
    }
    return () => enCours.current?.stop();
  }, [reduit, echelle]);

  const vers = (valeur: number) => {
    enCours.current?.stop();
    if (reduit) {
      echelle.setValue(1);
      return;
    }
    enCours.current = Animated.timing(echelle, {
      toValue: valeur,
      duration: DUREE_APPUI,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    });
    enCours.current.start();
  };
  return {
    transformation: { transform: [{ scale: echelle }] },
    onPressIn: () => vers(echelleAppuyee),
    onPressOut: () => vers(1),
  };
}

/**
 * Fondu d'une image réseau : `onLoadStart` et `onLoad` à brancher sur l'image. Seule une image
 * lente à venir apparaît en fondu ; une image du cache (retour sur l'écran, liste déjà vue)
 * s'affiche d'un coup, comme tout si la réduction des animations est active.
 */
export function useFonduImage() {
  const reduit = useMouvementReduit();
  const [opacite] = useState(() => new Animated.Value(0));
  const debut = useRef(0);
  const enCours = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => {
    if (reduit) {
      enCours.current?.stop();
      opacite.setValue(1);
    }
    return () => enCours.current?.stop();
  }, [reduit, opacite]);

  return {
    opacite,
    onLoadStart: () => {
      debut.current = Date.now();
    },
    onLoad: () => {
      enCours.current?.stop();
      if (reduit || Date.now() - debut.current < CHARGEMENT_LENT) {
        opacite.setValue(1);
        return;
      }
      enCours.current = Animated.timing(opacite, {
        toValue: 1,
        duration: DUREE_APPARITION,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      });
      enCours.current.start();
    },
  };
}
