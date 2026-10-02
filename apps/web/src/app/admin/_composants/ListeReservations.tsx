'use client';
import Link from 'next/link';
import { useOutils } from '@/components/Langue';
import { libelleStatut } from '@/lib/reservations';
import { useLecture, type Page } from '../_lib/rpc';
import { Charge, Vide } from './Etats';
import { Pagination } from './Pagination';

export type LigneReservation = {
  id: string; date_evenement: string; heure_debut: string | null; type_creneau: string; date_fin: string | null;
  lieu: string | null; statut: string; acompte_statut: string; created_at: string; prestation_titre: string | null;
  urgence: boolean; serie_rang: number | null; signalee_sans_reponse_le: string | null;
  montant: number | null; prix_convenu: boolean; client_id: string; client_nom: string | null;
  prestataire_id: string; prestataire_nom: string; famille: string | null;
};

export type FiltresReservations = {
  recherche?: string | null; filtre_statut?: string | null; du?: string | null; au?: string | null;
  prestataire?: string | null; client?: string | null; famille?: string | null; acompte?: string | null;
  montant_min?: number | null; montant_max?: number | null; sans_reponse?: boolean; tri?: string;
};

/** Tableau des réservations, pagination serveur. */
export function ListeReservations({
  filtres,
  page,
  aller,
  colonnes = ['client', 'prestataire'],
  acompte = false,
}: {
  filtres: FiltresReservations;
  page: number;
  aller: (page: number) => void;
  colonnes?: ('client' | 'prestataire')[];
  acompte?: boolean;
}) {
  const o = useOutils();
  const { t } = o;
  const lecture = useLecture<Page<LigneReservation> & { montant_total: number }>('admin_reservations', { ...filtres, page, taille: 25 });
  const statutAcompte = (s: string) => (s === 'paye' ? t('Acompte déclaré payé') : t('Pas d’acompte déclaré'));
  return (
    <Charge {...lecture}>
      {(d) =>
        d.lignes.length === 0 ? (
          <Vide titre={t('Aucune réservation')} texte={t('Aucune réservation ne correspond à ces critères.')} />
        ) : (
          <>
            <p className="note-source">
              {t('{n} réservations · montant déclaré cumulé : {montant}', { n: d.total, montant: o.fcfa(d.montant_total) })}
            </p>
            <div className="tableau-conteneur">
              <table className="tableau">
                <thead>
                  <tr>
                    <th scope="col">{t('Réservation')}</th>
                    {colonnes.includes('client') ? <th scope="col">{t('Client')}</th> : null}
                    {colonnes.includes('prestataire') ? <th scope="col">{t('Prestataire')}</th> : null}
                    <th scope="col">{t('Date')}</th>
                    <th scope="col">{t('Statut')}</th>
                    {acompte ? <th scope="col">{t('Acompte')}</th> : null}
                    <th scope="col" className="nombre">{t('Montant')}</th>
                    <th scope="col">{t('Créée le')}</th>
                  </tr>
                </thead>
                <tbody>
                  {d.lignes.map((r) => (
                    <tr key={r.id}>
                      <td className="principal" data-label={t('Réservation')}>
                        <Link className="lien-ligne chiffres" href={`/admin/reservations/${r.id}`}>
                          #{r.id.slice(0, 8)}
                        </Link>
                        <div className="tertiaire">
                          {r.prestation_titre ?? o.catalogue(r.famille)}
                          {r.urgence ? ` · ${t('Urgent')}` : ''}
                          {r.serie_rang ? ` · ${t('Série')}` : ''}
                        </div>
                      </td>
                      {colonnes.includes('client') ? (
                        <td data-label={t('Client')}>
                          <Link className="lien" href={`/admin/utilisateurs/${r.client_id}`}>
                            {r.client_nom ?? t('Sans nom')}
                          </Link>
                        </td>
                      ) : null}
                      {colonnes.includes('prestataire') ? (
                        <td data-label={t('Prestataire')}>
                          <Link className="lien" href={`/admin/prestataires/${r.prestataire_id}`}>
                            {r.prestataire_nom}
                          </Link>
                        </td>
                      ) : null}
                      <td data-label={t('Date')}>
                        {o.dateCourte(r.date_evenement)}
                        {r.heure_debut ? <span className="tertiaire"> · {r.heure_debut.slice(0, 5)}</span> : null}
                      </td>
                      <td data-label={t('Statut')}>
                        <span className={`statut ${r.statut}`}>{libelleStatut(o, r.statut as never)}</span>
                        {r.signalee_sans_reponse_le && r.statut === 'en_attente' ? (
                          <div className="erreur" role="alert">{t('Sans réponse 48 h')}</div>
                        ) : null}
                      </td>
                      {acompte ? (
                        <td data-label={t('Acompte')}>
                          <span className={`statut ${r.acompte_statut}`}>{statutAcompte(r.acompte_statut)}</span>
                        </td>
                      ) : null}
                      <td className="nombre" data-label={t('Montant')}>
                        {r.montant !== null ? o.fcfa(r.montant) : '—'}
                        {r.montant !== null && !r.prix_convenu ? <div className="tertiaire">{t('estimation')}</div> : null}
                      </td>
                      <td data-label={t('Créée le')}>{o.dateHeure(r.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={d.page} taille={d.taille} total={d.total} aller={aller} />
          </>
        )
      }
    </Charge>
  );
}
