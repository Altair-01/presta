'use client';
import { useEffect } from 'react';
import { supabaseNavigateur } from '@/lib/supabase/client';
import { useLangue } from './Langue';

/**
 * Dit au serveur la langue de l'interface du compte connecté : notifications
 * et notifications push sont écrites dans celle-ci. Une fois par compte, par
 * langue et par navigateur.
 */
export function SynchroLangue({ compte }: { compte: string | null }) {
  const langue = useLangue();
  useEffect(() => {
    if (!compte) return;
    const cle = `presta.langue.serveur.${compte}`;
    try {
      if (localStorage.getItem(cle) === langue) return;
    } catch {
      // Stockage bloqué : on envoie à chaque visite, sans conséquence.
    }
    void supabaseNavigateur()
      .rpc('definir_langue', { langue })
      .then(({ error }) => {
        if (error) return;
        try {
          localStorage.setItem(cle, langue);
        } catch {
          // Idem.
        }
      });
  }, [compte, langue]);
  return null;
}
