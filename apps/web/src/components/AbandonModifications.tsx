'use client';
import { useEffect, useRef } from 'react';
import type { useModifications } from '@/lib/client/useModifications';
import { useOutils } from './Langue';

export function AbandonModifications({ etat }: { etat: ReturnType<typeof useModifications> }) {
  const dialogue = useRef<HTMLDialogElement>(null);
  const { t } = useOutils();
  useEffect(() => {
    const d = dialogue.current;
    if (etat.destination && !d?.open) d?.showModal();
    else if (!etat.destination && d?.open) d.close();
  }, [etat.destination]);
  return <dialog ref={dialogue} className="dialogue abandon-modifications" aria-labelledby="titre-abandon" onCancel={etat.rester} onClose={etat.rester}>
    <h2 id="titre-abandon">{t('Quitter sans enregistrer vos modifications ?')}</h2>
    <p>{t('Les modifications non enregistrées de cette page seront perdues.')}</p>
    <div className="ligne">
      <button type="button" className="bouton plein" onClick={etat.rester}>{t('Continuer la saisie')}</button>
      <button type="button" className="bouton vide" onClick={etat.quitter}>{t('Quitter sans enregistrer')}</button>
    </div>
  </dialog>;
}
