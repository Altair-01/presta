'use client';
import { useId, useState, type InputHTMLAttributes } from 'react';
import { useT } from './Langue';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'id'> & {
  libelle: string;
  /** Règle à respecter, affichée sous le champ et lue avec lui. */
  aide?: string;
  erreur?: string;
};

/**
 * Mot de passe masqué par défaut, avec « Afficher / Masquer » (retour des
 * testeurs, 05/10/2026). Le bouton est de type « button » : il ne soumet
 * jamais le formulaire, et la valeur saisie ne bouge pas. Un clic à la souris
 * ou au doigt laisse le focus dans le champ : le clavier du téléphone reste
 * ouvert. Nom, autocomplete et copier-coller inchangés : les gestionnaires de
 * mots de passe reconnaissent le champ.
 */
export function ChampMotDePasse({ libelle, aide, erreur, ...props }: Props) {
  const t = useT();
  const id = useId();
  const [visible, setVisible] = useState(false);
  const decrit = [aide ? `${id}-aide` : null, erreur ? `${id}-erreur` : null].filter(Boolean).join(' ') || undefined;
  return (
    <div className="champ">
      <label htmlFor={id}>{libelle}</label>
      <div className="mot-de-passe">
        <input
          {...props}
          id={id}
          type={visible ? 'text' : 'password'}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          aria-invalid={erreur ? true : undefined}
          aria-describedby={decrit}
        />
        <button
          type="button"
          className="oeil"
          aria-label={visible ? t('Masquer le mot de passe') : t('Afficher le mot de passe')}
          aria-controls={id}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setVisible((v) => !v)}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z" />
            <circle cx="12" cy="12" r="3" />
            {visible ? <path d="M4 4l16 16" /> : null}
          </svg>
        </button>
      </div>
      {aide ? (
        <span id={`${id}-aide`} className="petit secondaire">
          {aide}
        </span>
      ) : null}
      {erreur ? (
        <span className="erreur" id={`${id}-erreur`} role="alert">
          {erreur}
        </span>
      ) : null}
    </div>
  );
}
