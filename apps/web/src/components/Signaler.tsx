'use client';
import { useId, useRef, useState } from 'react';
import { signalement } from '@presta/schemas';
import { supabaseNavigateur } from '@/lib/supabase/client';
import { useT } from './Langue';

type Cible = 'prestataire' | 'avis' | 'message' | 'profil';

/**
 * « Signaler » : une fiche, un avis, un message reçu. Le signalement part à
 * l'équipe de modération (qui ne voit que l'élément signalé, jamais la
 * conversation entière).
 */
export function Signaler({ cible, id, libelle, compact }: { cible: Cible; id: string; libelle?: string; compact?: boolean }) {
  const t = useT();
  const boite = useRef<HTMLDialogElement>(null);
  const [motif, setMotif] = useState('');
  const [details, setDetails] = useState('');
  const [etat, setEtat] = useState<'saisie' | 'envoi' | 'envoye'>('saisie');
  const [erreur, setErreur] = useState<string | null>(null);
  const identifiant = useId();

  const motifs: [string, string][] = [
    ['arnaque', t('Arnaque ou tentative de fraude')],
    ['harcelement', t('Harcèlement, menaces ou insultes')],
    ['contenu_inapproprie', t('Contenu inapproprié')],
    ['faux_profil', t('Faux profil ou usurpation')],
    ['spam', t('Publicité ou spam')],
    ['autre', t('Autre')],
  ];

  function ouvrir() {
    setMotif('');
    setDetails('');
    setErreur(null);
    setEtat('saisie');
    boite.current?.showModal();
  }

  async function envoyer(e: React.FormEvent) {
    e.preventDefault();
    const saisie = signalement.safeParse({ cible_type: cible, cible_id: id, motif, details: details || undefined });
    if (!saisie.success) return setErreur(t(saisie.error.issues[0].message));
    setEtat('envoi');
    const { error } = await supabaseNavigateur().rpc('signaler', { ...saisie.data, details: saisie.data.details || undefined });
    if (error) {
      setEtat('saisie');
      const connus: Record<string, string> = {
        connexion_requise: t('Connectez-vous pour signaler.'),
        soi_meme: t('Vous ne pouvez pas vous signaler vous-même.'),
        trop_de_signalements: t('Vous avez envoyé beaucoup de signalements aujourd’hui. Réessayez demain.'),
        introuvable: t('Cet élément n’est plus disponible.'),
      };
      return setErreur(connus[error.hint ?? ''] ?? t('Envoi impossible pour le moment. Réessayez dans un instant.'));
    }
    setEtat('envoye');
  }

  return (
    <>
      <button type="button" className={compact ? 'lien-compact' : 'bouton discret petit'} onClick={ouvrir}>
        {libelle ?? t('Signaler')}
      </button>
      <dialog ref={boite} className="dialogue" aria-labelledby={`${identifiant}-titre`}>
        {etat === 'envoye' ? (
          <div className="pile">
            <h2 id={`${identifiant}-titre`}>{t('Merci')}</h2>
            <p className="secondaire">{t('L’équipe Presta Konnect va examiner votre signalement.')}</p>
            <button className="bouton vide" onClick={() => boite.current?.close()}>
              {t('Fermer')}
            </button>
          </div>
        ) : (
          <form className="pile" onSubmit={envoyer}>
            <h2 id={`${identifiant}-titre`}>{t('Signaler')}</h2>
            <fieldset className="pile" style={{ border: 0, padding: 0, margin: 0 }}>
              <legend className="secondaire petit">{t('Pourquoi signalez-vous cet élément ?')}</legend>
              {motifs.map(([valeur, texte]) => (
                <label key={valeur} className="bascule">
                  <input type="radio" name={`${identifiant}-motif`} value={valeur} checked={motif === valeur} onChange={() => setMotif(valeur)} />
                  <div>{texte}</div>
                </label>
              ))}
            </fieldset>
            <label className="champ">
              {t('Précisions (facultatif)')}
              <textarea value={details} onChange={(e) => setDetails(e.target.value)} maxLength={2000} />
            </label>
            {erreur ? (
              <p className="erreur" role="alert">
                {erreur}
              </p>
            ) : null}
            <div className="ligne" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="bouton vide" onClick={() => boite.current?.close()}>
                {t('Annuler')}
              </button>
              <button className="bouton plein" disabled={etat === 'envoi'}>
                {t('Envoyer')}
              </button>
            </div>
          </form>
        )}
      </dialog>
    </>
  );
}
