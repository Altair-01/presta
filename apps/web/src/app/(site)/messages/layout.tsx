'use client';
import { useEffect } from 'react';
import { useSelectedLayoutSegment } from 'next/navigation';
import { Connecte } from '@/components/Connecte';
import { ListeConversations } from '@/components/ListeConversations';

/**
 * Messagerie côte à côte (13/10/2026) : sur grand écran, la liste des conversations à gauche et
 * le fil ouvert à droite ; sur téléphone, l'une ou l'autre (CSS `.messagerie`, selon `data-fil`).
 */
export default function MessagerieLayout({ children }: { children: React.ReactNode }) {
  const actif = useSelectedLayoutSegment();
  // La colonne de la liste reste sous l'en-tête collant, dont la hauteur varie (une ou deux lignes).
  useEffect(() => {
    const entete = document.querySelector<HTMLElement>('.entete');
    if (!entete) return;
    const poser = () => document.documentElement.style.setProperty('--hauteur-entete', `${entete.offsetHeight}px`);
    poser();
    const observateur = new ResizeObserver(poser);
    observateur.observe(entete);
    return () => observateur.disconnect();
  }, []);
  return (
    <div className="messagerie" data-fil={actif ? 'ouvert' : 'ferme'}>
      <aside className="messagerie-liste">
        <Connecte>{(moi) => <ListeConversations moi={moi} actif={actif} />}</Connecte>
      </aside>
      <section className="messagerie-fil">{children}</section>
    </div>
  );
}
