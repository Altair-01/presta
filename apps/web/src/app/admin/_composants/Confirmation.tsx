'use client';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { raisonAdmin, raisonFacultative } from '@presta/schemas';
import { useOutils } from '@/components/Langue';

/**
 * Confirmation d'une action sensible, dans une vraie boîte de dialogue
 * (focus retenu, Échap pour fermer). `raison` : champ obligatoire, conservé
 * au journal d'audit. `executer` renvoie un message d'erreur, ou null.
 */
export function Confirmation({
  ouverte,
  titre,
  texte,
  libelleConfirmer,
  raison,
  danger,
  executer,
  fermer,
  enPlus,
}: {
  ouverte: boolean;
  titre: string;
  texte: string;
  libelleConfirmer: string;
  raison?: 'obligatoire' | 'facultative';
  danger?: boolean;
  executer: (raison: string) => Promise<string | null>;
  fermer: () => void;
  enPlus?: ReactNode;
}) {
  const { t } = useOutils();
  const boite = useRef<HTMLDialogElement>(null);
  const [motif, setMotif] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const id = useId();

  useEffect(() => {
    const d = boite.current;
    if (!d) return;
    if (ouverte && !d.open) {
      setMotif('');
      setErreur(null);
      d.showModal();
    } else if (!ouverte && d.open) {
      d.close();
    }
  }, [ouverte]);

  async function confirmer(e: React.FormEvent) {
    e.preventDefault();
    const saisie = (raison === 'obligatoire' ? raisonAdmin : raisonFacultative).safeParse(motif);
    if (!saisie.success) {
      setErreur(t(saisie.error.issues[0].message));
      return;
    }
    setEnvoi(true);
    setErreur(null);
    const probleme = await executer(saisie.data);
    setEnvoi(false);
    if (probleme) return setErreur(probleme);
    fermer();
  }

  return (
    <dialog ref={boite} className="dialogue" aria-labelledby={`${id}-titre`} onClose={fermer}>
      <form className="pile" onSubmit={confirmer}>
        <h2 id={`${id}-titre`}>{titre}</h2>
        <p className="secondaire">{texte}</p>
        {enPlus}
        {raison ? (
          <label className="champ">
            {raison === 'obligatoire' ? t('Raison (obligatoire)') : t('Raison (facultative)')}
            <textarea value={motif} onChange={(e) => setMotif(e.target.value)} maxLength={1000} aria-required={raison === 'obligatoire'} />
          </label>
        ) : null}
        {erreur ? (
          <p className="erreur" role="alert">
            {erreur}
          </p>
        ) : null}
        <div className="ligne fin">
          <button type="button" className="bouton vide" onClick={fermer} disabled={envoi}>
            {t('Annuler')}
          </button>
          <button type="submit" className={`bouton ${danger ? 'danger' : 'plein'}`} disabled={envoi}>
            {libelleConfirmer}
          </button>
        </div>
      </form>
    </dialog>
  );
}
