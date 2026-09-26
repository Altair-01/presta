'use client';
import { useOutils } from '@/components/Langue';
import { useFiltres, ouNull } from '../_lib/url';
import { Garde } from '../_composants/Etats';
import { ListeReservations } from '../_composants/ListeReservations';

/**
 * Paiements : aucun prestataire de paiement n'est encore intégré (Wave /
 * Orange Money prévus). La page montre ce qui existe réellement — l'acompte
 * déclaré sur chaque réservation — et le dit clairement.
 */
export default function Paiements() {
  const o = useOutils();
  const { t } = o;
  const { valeurs, page, changer } = useFiltres(['acompte', 'du', 'au'] as const);
  return (
    <Garde permission="payments.read">
      <div className="entete-page">
        <div className="pile">
          <h1>{t('Paiements')}</h1>
          <p className="secondaire">{t('Acomptes déclarés sur les réservations.')}</p>
        </div>
      </div>
      <p className="bandeau-info">
        {t('Aucun paiement ne transite encore par Presta Konnect : pas de transaction, de commission, de remboursement ni de webhook à superviser. Cette page affiche l’acompte tel qu’il est déclaré sur chaque réservation. Le suivi des transactions arrivera avec l’intégration de Wave et d’Orange Money.')}
      </p>
      <div className="filtres">
        <label className="champ">
          {t('Acompte')}
          <select className="saisie" value={valeurs.acompte} onChange={(e) => changer({ acompte: e.target.value })}>
            <option value="">{t('Tous')}</option>
            <option value="paye">{t('Acompte déclaré payé')}</option>
            <option value="non_paye">{t('Pas d’acompte déclaré')}</option>
          </select>
        </label>
        <label className="champ">
          {t('Du')}
          <input className="saisie" type="date" value={valeurs.du} onChange={(e) => changer({ du: e.target.value })} />
        </label>
        <label className="champ">
          {t('Au')}
          <input className="saisie" type="date" value={valeurs.au} onChange={(e) => changer({ au: e.target.value })} />
        </label>
      </div>
      <ListeReservations
        acompte
        page={page}
        aller={(p) => changer({ page: p })}
        filtres={{ acompte: ouNull(valeurs.acompte), du: ouNull(valeurs.du), au: ouNull(valeurs.au), tri: 'date' }}
      />
    </Garde>
  );
}
