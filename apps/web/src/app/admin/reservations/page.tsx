'use client';
import { useOutils } from '@/components/Langue';
import { useFamilles } from '../_lib/catalogue';
import { useFiltres, useSaisieDifferee, ouNull } from '../_lib/url';
import { Garde } from '../_composants/Etats';
import { ListeReservations } from '../_composants/ListeReservations';
import { BoutonExport } from '../_composants/Export';

export default function Reservations() {
  const o = useOutils();
  const { t } = o;
  const { valeurs, page, changer } = useFiltres(['q', 'statut', 'du', 'au', 'famille', 'acompte', 'min', 'max', 'tri', 'prestataire', 'client', 'sans_reponse'] as const);
  const [saisie, setSaisie] = useSaisieDifferee(valeurs.q, (q) => changer({ q }));
  const familles = useFamilles();

  return (
    <Garde permission="bookings.read">
      <div className="entete-page">
        <div className="pile">
          <h1>{t('Réservations')}</h1>
          <p className="secondaire">{t('Toutes les demandes et réservations de la plateforme.')}</p>
        </div>
        <BoutonExport type="reservations" du={valeurs.du} au={valeurs.au} />
      </div>
      <div className="filtres" role="search">
        <label className="champ large">
          {t('Rechercher')}
          <input className="saisie" type="search" value={saisie} onChange={(e) => setSaisie(e.target.value)} placeholder={t('N°, client, prestataire, prestation')} />
        </label>
        <label className="champ">
          {t('Statut')}
          <select className="saisie" value={valeurs.statut} onChange={(e) => changer({ statut: e.target.value, sans_reponse: null })}>
            <option value="">{t('Tous')}</option>
            <option value="en_attente">{t('En attente')}</option>
            <option value="confirmee">{t('Confirmée')}</option>
            <option value="terminee">{t('Terminée')}</option>
            <option value="refusee">{t('Refusée')}</option>
            <option value="annulee">{t('Annulée')}</option>
          </select>
        </label>
        <label className="champ">
          {t('Famille')}
          <select className="saisie" value={valeurs.famille} onChange={(e) => changer({ famille: e.target.value })}>
            <option value="">{t('Toutes')}</option>
            {familles.map((f) => (
              <option key={f.id} value={f.id}>
                {o.catalogue(f.label)}
              </option>
            ))}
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
        <label className="champ">
          {t('Montant min.')}
          <input className="saisie" type="number" min={0} inputMode="numeric" value={valeurs.min} onChange={(e) => changer({ min: e.target.value })} />
        </label>
        <label className="champ">
          {t('Montant max.')}
          <input className="saisie" type="number" min={0} inputMode="numeric" value={valeurs.max} onChange={(e) => changer({ max: e.target.value })} />
        </label>
        <label className="champ">
          {t('Trier par')}
          <select className="saisie" value={valeurs.tri || 'creation'} onChange={(e) => changer({ tri: e.target.value })}>
            <option value="creation">{t('Création récente')}</option>
            <option value="date">{t('Date de prestation')}</option>
            <option value="montant">{t('Montant')}</option>
          </select>
        </label>
        {valeurs.sans_reponse || valeurs.prestataire || valeurs.client ? (
          <button className="bouton discret" onClick={() => changer({ sans_reponse: null, prestataire: null, client: null })}>
            {t('Retirer les filtres liés')}
          </button>
        ) : null}
      </div>
      <ListeReservations
        page={page}
        aller={(p) => changer({ page: p })}
        filtres={{
          recherche: ouNull(valeurs.q),
          filtre_statut: ouNull(valeurs.statut),
          du: ouNull(valeurs.du),
          au: ouNull(valeurs.au),
          famille: ouNull(valeurs.famille),
          montant_min: valeurs.min ? Number(valeurs.min) : null,
          montant_max: valeurs.max ? Number(valeurs.max) : null,
          prestataire: ouNull(valeurs.prestataire),
          client: ouNull(valeurs.client),
          sans_reponse: valeurs.sans_reponse === '1',
          tri: valeurs.tri || 'creation',
        }}
      />
    </Garde>
  );
}
