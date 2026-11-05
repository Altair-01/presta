'use client';
import { useEffect, useId, useRef, useState } from 'react';
import { dateLue } from '@/lib/dateLue';
import { useOutils } from './Langue';

/**
 * Le segment « Quand » de la barre de recherche (lot 4, 05/11/2026).
 *
 * Un champ date natif écrit la date dans la langue du navigateur, pas dans celle de la page :
 * « 11/14/2026 » sur une page française. Le segment montre donc la date en toutes lettres, dans la
 * langue de la page (« samedi 14 novembre », « Saturday 14 November »), et garde le champ natif
 * pour choisir — son calendrier, sa roue sur téléphone, sa valeur envoyée (`jour`, aaaa-mm-jj).
 *
 * Vide par défaut, jamais aujourd'hui présélectionné ; une date choisie s'efface d'un geste.
 * Au doigt, le champ natif transparent reçoit la touche (le système ouvre son sélecteur) ;
 * à la souris et au clavier, le bouton ouvre le calendrier du navigateur (`showPicker`).
 */
export function ChampDate({ defaultValue, min }: { defaultValue?: string; min: string }) {
  const o = useOutils();
  const { t } = o;
  const id = useId();
  const natif = useRef<HTMLInputElement>(null);
  const [jour, setJour] = useState(defaultValue && /^\d{4}-\d{2}-\d{2}$/.test(defaultValue) ? defaultValue : '');
  // Sans `showPicker` (navigateur ancien), le champ natif s'affiche tel quel : rien n'est perdu.
  const [repli, setRepli] = useState(false);

  // R29-1 : au doigt, le champ natif peut recevoir une date — ou être vidé — avant que les scripts
  // ne soient chargés. React n'en est pas averti ; le champ, lui, enverra sa valeur. On relit donc
  // sa valeur réelle une fois l'hydratation faite, vide comprise (la date est facultative) : ce qui
  // est affiché est ce qui part.
  useEffect(() => {
    const valeur = natif.current?.value ?? '';
    if (valeur === '' || /^\d{4}-\d{2}-\d{2}$/.test(valeur)) setJour(valeur);
    // Une seule lecture, au montage : ensuite, `onChange` suit le champ.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ouvrir = () => {
    const el = natif.current;
    if (!el) return;
    try {
      if (typeof el.showPicker !== 'function') throw new Error('showPicker');
      el.showPicker();
    } catch {
      setRepli(true);
      requestAnimationFrame(() => el.focus());
    }
  };

  return (
    <div className={`segment segment-date${repli ? ' repli' : ''}`}>
      <span className="segment-texte">
        <span className="segment-titre" id={`${id}-titre`}>
          {t('Quand')} <span className="facultatif">· {t('facultatif')}</span>
        </span>
        <button
          type="button"
          className="date-choix chiffres"
          id={`${id}-valeur`}
          aria-labelledby={`${id}-titre ${id}-valeur`}
          onClick={ouvrir}
        >
          {jour ? dateLue(jour, o.locale) : <span className="date-vide">{t('Toutes les dates')}</span>}
        </button>
        <input
          ref={natif}
          className="date-natif"
          type="date"
          name="jour"
          min={min}
          value={jour}
          onChange={(e) => setJour(e.target.value)}
          aria-labelledby={repli ? `${id}-titre` : undefined}
          tabIndex={repli ? 0 : -1}
          aria-hidden={repli ? undefined : true}
        />
      </span>
      {jour ? (
        <button
          type="button"
          className="date-effacer"
          onClick={() => {
            setJour('');
            // R29-2 : le focus revient au contrôle visible — le champ natif en repli (le bouton y est
            // masqué), le bouton localisé sinon. Jamais au document.
            (repli ? natif.current : document.getElementById(`${id}-valeur`))?.focus();
          }}
          aria-label={t('Effacer la date')}
        >
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M6 6l12 12M18 6 6 18" />
          </svg>
        </button>
      ) : null}
    </div>
  );
}
