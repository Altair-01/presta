'use client';
import { LANGUES } from '@presta/i18n/src/noyau';
import { useChangerLangue, useLangue, useT } from './Langue';

/**
 * Choix de la langue, en bas de page. Par défaut, le site suit la langue du
 * navigateur ; ce choix sert à qui lit mieux l'autre langue que celle de son
 * appareil. Chaque langue se nomme dans la sienne.
 */
export function ChoixLangue() {
  const langue = useLangue();
  const changer = useChangerLangue();
  const t = useT();
  return (
    <div className="choix-langue" role="group" aria-label={t('Langue')}>
      {LANGUES.map((l) => (
        <button key={l.code} type="button" lang={l.code} aria-pressed={l.code === langue} onClick={() => l.code !== langue && changer(l.code)}>
          {l.nom}
        </button>
      ))}
    </div>
  );
}
