'use client';
import { useState } from 'react';
import { fermerSession } from '@/app/actions/compte';

/**
 * Déconnexion de ce navigateur seulement ; « tous les appareils » révoque en
 * plus les sessions ouvertes ailleurs (téléphone, autre ordinateur).
 *
 * L'accueil est rechargé entièrement : annoncer d'abord la fin de session
 * faisait réagir la page protégée, qui renvoyait parfois vers la connexion au
 * lieu de l'accueil (audit UX du 05/10/2026, WEB-012), et rien de la session
 * ne doit rester en mémoire.
 */
export function BoutonDeconnexion({ libelle, libellePartout, confirmation }: { libelle: string; libellePartout: string; confirmation: string }) {
  const [enCours, setEnCours] = useState(false);

  async function sortir(scope: 'local' | 'global') {
    if (enCours || (scope === 'global' && !confirm(confirmation))) return;
    setEnCours(true);
    await fermerSession(scope);
    window.location.replace('/');
  }

  return (
    <div className="ligne">
      <button
        className="bouton vide"
        style={{ color: 'var(--erreur)', borderColor: 'rgba(224,138,138,0.5)' }}
        onClick={() => sortir('local')}
        disabled={enCours}
        aria-busy={enCours}
      >
        {libelle}
      </button>
      <button className="bouton discret" onClick={() => sortir('global')} disabled={enCours}>
        {libellePartout}
      </button>
    </div>
  );
}
