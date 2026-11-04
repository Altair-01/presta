'use client';
import { createContext, useContext } from 'react';

type Activite = {
  compte: string | undefined;
  messages: number | null;
  notifications: number | null;
  recharger: () => void;
};
export const ContexteActivite = createContext<Activite>({ compte: undefined, messages: null, notifications: null, recharger: () => {} });
export const useActivite = () => useContext(ContexteActivite);
