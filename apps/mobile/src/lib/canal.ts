import { useRef } from 'react';

/**
 * Nom de canal temps réel propre à une instance de hook.
 *
 * `supabase.channel(nom)` renvoie le canal existant si le nom est déjà pris :
 * deux écrans montés en même temps avec le même hook recevraient alors un
 * canal déjà abonné, et l'ajout d'un écouteur lèverait une erreur.
 */
export function useNomCanal(prefixe: string) {
  const suffixe = useRef(Math.random().toString(36).slice(2, 10));
  return `${prefixe}-${suffixe.current}`;
}
