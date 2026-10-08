'use client';
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

type Ton = 'succes' | 'erreur' | 'info';
type Toast = { id: number; message: string; ton: Ton };

const Contexte = createContext<(message: string, ton?: Ton) => void>(() => {});

/**
 * Confirmations discrètes en bas de l'écran (08/10/2026) : « Ajouté à vos
 * favoris », « Paramètre modifié »… Elles disparaissent d'elles-mêmes après
 * 4 s ; les lecteurs d'écran les annoncent sans voler le focus (aria-live).
 * Un état durable ou une erreur bloquante reste écrit dans la page.
 */
export function FournisseurToasts({ children }: { children: ReactNode }) {
  const [liste, setListe] = useState<Toast[]>([]);
  const suivant = useRef(0);
  const afficher = useCallback((message: string, ton: Ton = 'succes') => {
    const id = ++suivant.current;
    setListe((l) => [...l.slice(-2), { id, message, ton }]);
    window.setTimeout(() => setListe((l) => l.filter((x) => x.id !== id)), 4000);
  }, []);
  return (
    <Contexte.Provider value={afficher}>
      {children}
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-[calc(16px+env(safe-area-inset-bottom,0px))] z-50 flex flex-col items-center gap-2 px-4"
      >
        {liste.map((x) => (
          <div
            key={x.id}
            className={cn(
              'pointer-events-auto flex max-w-[440px] items-center gap-3 rounded-full border bg-card px-5 py-3 text-[15px] font-medium text-foreground shadow-[0_14px_40px_rgba(13,40,30,0.16)]',
              'animate-[entree-toast_0.2s_ease-out] motion-reduce:animate-none',
              x.ton === 'erreur' ? 'border-destructive/40' : 'border-border',
            )}
          >
            <span
              aria-hidden="true"
              className={cn(
                'grid size-6 shrink-0 place-items-center rounded-full text-[13px] font-bold text-white',
                x.ton === 'succes' && 'bg-primary',
                x.ton === 'erreur' && 'bg-destructive',
                x.ton === 'info' && 'bg-muted-foreground',
              )}
            >
              {x.ton === 'succes' ? '✓' : x.ton === 'erreur' ? '!' : 'i'}
            </span>
            {x.message}
          </div>
        ))}
      </div>
    </Contexte.Provider>
  );
}

/** Afficher une confirmation : `const toast = useToast()`, puis `toast(message)`. */
export function useToast() {
  return useContext(Contexte);
}
