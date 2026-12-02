'use client';
import { useEffect, useState } from 'react';
import { useT } from './Langue';
import { Signe } from './Signe';

/**
 * Page en cours de chargement (audit UX du 05/10/2026 : plus jamais d'écran
 * vide sans explication). L'indicateur — le logo, dont le soleil bat — paraît après 300 ms, pour ne pas
 * clignoter sur une connexion rapide ; après 5 s, la page dit pourquoi elle
 * attend. Le client de Supabase réessaie trois fois une lecture ratée (1, 2
 * puis 4 s) avant de rendre l'erreur, que la page affiche alors avec
 * « Réessayer ».
 */
export function Chargement({ enLigne }: { enLigne?: boolean } = {}) {
  const t = useT();
  const [etape, setEtape] = useState(0);
  useEffect(() => {
    const visible = setTimeout(() => setEtape(1), 300);
    const lent = setTimeout(() => setEtape(2), 5_000);
    return () => {
      clearTimeout(visible);
      clearTimeout(lent);
    };
  }, []);
  return (
    <div className={enLigne ? 'chargement' : 'page chargement'} role="status" aria-live="polite" aria-busy="true">
      {etape >= 1 ? <span className="signe-chargement" aria-hidden="true"><Signe /></span> : null}
      <span className={etape >= 1 ? undefined : 'visuellement-cache'}>{t('Chargement…')}</span>
      {etape >= 2 ? <p className="secondaire">{t('La connexion est lente. Le chargement continue…')}</p> : null}
    </div>
  );
}
