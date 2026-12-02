import type { AuthChangeEvent, Session } from '@supabase/supabase-js';

type EtatSession = { session: Session | null; loading: boolean };
type SourceSession = {
  onAuthStateChange(rappel: (evenement: AuthChangeEvent, session: Session | null) => void): {
    data: { subscription: { unsubscribe(): void } };
  };
};

/** Un état partagé en mémoire : une nouvelle vue lit la session déjà restaurée. */
export function creerEtatSession(source: SourceSession, changementDeCompte?: () => void) {
  let etat: EtatSession = { session: null, loading: true };
  let actif = true;
  const ecouteurs = new Set<() => void>();
  // Supabase émet INITIAL_SESSION après lecture du stockage sécurisé, puis les changements.
  // Aucune seconde lecture par écran : elle recréerait un état « non connecté » provisoire.
  const { data } = source.onAuthStateChange((_evenement, session) => {
    if (!actif) return;
    if (etat.session?.user.id !== session?.user.id) changementDeCompte?.();
    etat = { session, loading: false };
    ecouteurs.forEach((ecouter) => ecouter());
  });
  return {
    lire: () => etat,
    suivre: (ecouter: () => void) => {
      ecouteurs.add(ecouter);
      return () => { ecouteurs.delete(ecouter); };
    },
    arreter: () => {
      actif = false;
      data.subscription.unsubscribe();
      ecouteurs.clear();
    },
  };
}
