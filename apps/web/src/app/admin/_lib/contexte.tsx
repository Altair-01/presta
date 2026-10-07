'use client';
import { createContext, useContext, type ReactNode } from 'react';

/** L'administrateur connecté, tel que la base le décrit (admin_moi). */
export type MoiAdmin = {
  id: string;
  nom: string | null;
  role: string;
  role_libelle: string;
  /** Second facteur (ANO-010) : sans « valide », aucune permission n'est donnée. */
  second_facteur?: 'a_configurer' | 'a_verifier' | 'valide';
  permissions: string[];
};

const Contexte = createContext<MoiAdmin | null>(null);

export function FournisseurAdmin({ moi, children }: { moi: MoiAdmin; children: ReactNode }) {
  return <Contexte.Provider value={moi}>{children}</Contexte.Provider>;
}

export function useMoiAdmin(): MoiAdmin {
  const moi = useContext(Contexte);
  if (!moi) throw new Error('useMoiAdmin hors de l’espace administrateur');
  return moi;
}

/**
 * La permission pour l'interface (afficher un lien, un bouton). Elle ne
 * protège rien : chaque fonction de la base revérifie la sienne.
 */
export function usePeut() {
  const moi = useMoiAdmin();
  return (permission: string) => moi.permissions.includes(permission);
}
