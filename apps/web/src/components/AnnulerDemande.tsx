'use client';
import { useState } from 'react';
import { supabaseNavigateur } from '@/lib/supabase/client';
import { useOutils } from './Langue';

/**
 * Le client retire sa demande tant qu'elle attend une réponse ; le prestataire
 * en est prévenu, et une série s'annule avec sa première date. Confirmation
 * sur place, en deux temps : rien ne part sur un seul clic.
 */
export function AnnulerDemande({
  reservation,
  onAnnulee,
}: {
  reservation: { id: string; serie_occurrences: number | null };
  onAnnulee: () => void;
}) {
  const { t } = useOutils();
  const [etape, setEtape] = useState<'repos' | 'confirmer' | 'envoi'>('repos');
  const [erreur, setErreur] = useState<string | null>(null);

  async function annuler() {
    setEtape('envoi');
    setErreur(null);
    const { data, error } = await supabaseNavigateur()
      .from('reservations')
      .update({ statut: 'annulee' })
      .eq('id', reservation.id)
      .eq('statut', 'en_attente')
      .select('id');
    if (error) {
      setEtape('confirmer');
      return setErreur(t('Demande non annulée. Vérifiez votre connexion, puis réessayez.'));
    }
    setEtape('repos');
    // Rien n'a bougé : le prestataire a répondu entre-temps.
    if (!data?.length) setErreur(t('Le prestataire a déjà répondu : cette demande ne s’annule plus ici.'));
    onAnnulee();
  }

  if (etape === 'repos') {
    return (
      <div className="pile">
        <button type="button" className="bouton discret petit" style={{ justifySelf: 'start' }} onClick={() => setEtape('confirmer')}>
          {t('Annuler ma demande')}
        </button>
        {erreur ? (
          <p className="erreur" role="alert">
            {erreur}
          </p>
        ) : null}
      </div>
    );
  }
  return (
    <div className="pile" role="group" aria-label={t('Annuler cette demande ?')}>
      <p className="secondaire">
        <strong>{t('Annuler cette demande ?')}</strong>{' '}
        {reservation.serie_occurrences
          ? t('Toutes les dates de la série seront annulées. Le prestataire en sera prévenu.')
          : t('Le prestataire en sera prévenu.')}
      </p>
      <div className="ligne">
        <button type="button" className="bouton vide petit" disabled={etape === 'envoi'} onClick={annuler}>
          {t('Annuler la demande')}
        </button>
        <button type="button" className="bouton discret petit" onClick={() => setEtape('repos')}>
          {t('Garder')}
        </button>
      </div>
      {erreur ? (
        <p className="erreur" role="alert">
          {erreur}
        </p>
      ) : null}
    </div>
  );
}
