'use client';
import Link from 'next/link';
import { useOutils } from '@/components/Langue';
import { libelleMotifLitige, libelleStatutLitige, MOTIFS_LITIGE } from '@/lib/litiges';
import { useLecture, type Page } from '../_lib/rpc';
import { useFiltres, ouNull } from '../_lib/url';
import { Charge, Garde, Vide } from '../_composants/Etats';
import { Pagination } from '../_composants/Pagination';

type Ligne = {
  id: string; created_at: string; maj_le: string; statut: string; motif: string; reservation_id: string; remboursement_propose_fcfa: number | null;
  ouvert_par: string | null; partie_adverse: string | null; prestataire: string; montant: number | null; messages: number;
};

export default function Litiges() {
  const o = useOutils();
  const { t } = o;
  const { valeurs, page, changer } = useFiltres(['statut', 'motif'] as const);
  const statut = valeurs.statut || 'actifs';
  const lecture = useLecture<Page<Ligne>>('admin_litiges', {
    filtre_statut: statut === 'tous' ? null : statut,
    motif: ouNull(valeurs.motif),
    page,
    taille: 25,
  });
  return (
    <Garde permission="disputes.read">
      <div className="entete-page">
        <div className="pile">
          <h1>{t('Litiges')}</h1>
          <p className="secondaire">{t('Litiges ouverts par les clients ou les prestataires sur une réservation. Les plus anciens d’abord.')}</p>
        </div>
      </div>
      <div className="filtres">
        <label className="champ">
          {t('Statut')}
          <select className="saisie" value={statut} onChange={(e) => changer({ statut: e.target.value === 'actifs' ? null : e.target.value })}>
            <option value="actifs">{t('À traiter')}</option>
            {['ouvert', 'en_examen', 'attente_infos', 'resolu', 'rejete', 'clos'].map((s) => (
              <option key={s} value={s}>
                {libelleStatutLitige(o, s)}
              </option>
            ))}
            <option value="tous">{t('Tous')}</option>
          </select>
        </label>
        <label className="champ">
          {t('Motif')}
          <select className="saisie" value={valeurs.motif} onChange={(e) => changer({ motif: e.target.value })}>
            <option value="">{t('Tous')}</option>
            {MOTIFS_LITIGE.map((m) => (
              <option key={m} value={m}>
                {libelleMotifLitige(o, m)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <Charge {...lecture}>
        {(d) =>
          d.lignes.length === 0 ? (
            <Vide titre={t('Aucun litige')} texte={statut === 'actifs' ? t('Rien à traiter pour le moment.') : t('Aucun litige ne correspond à ces critères.')} />
          ) : (
            <>
              <div className="tableau-conteneur">
                <table className="tableau">
                  <thead>
                    <tr>
                      <th scope="col">{t('Litige')}</th>
                      <th scope="col">{t('Parties')}</th>
                      <th scope="col" className="nombre">{t('Montant')}</th>
                      <th scope="col">{t('Statut')}</th>
                      <th scope="col">{t('Ouvert le')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.lignes.map((l) => (
                      <tr key={l.id}>
                        <td className="principal" data-label={t('Litige')}>
                          <Link className="lien-ligne" href={`/admin/litiges/${l.id}`}>
                            {libelleMotifLitige(o, l.motif)}
                          </Link>
                          <div className="tertiaire">
                            {l.prestataire} · {t('{n} messages', { n: l.messages })}
                          </div>
                        </td>
                        <td data-label={t('Parties')}>
                          {l.ouvert_par ?? t('Compte supprimé')} → {l.partie_adverse ?? t('Compte supprimé')}
                        </td>
                        <td className="nombre" data-label={t('Montant')}>{l.montant !== null ? o.fcfa(l.montant) : '—'}</td>
                        <td data-label={t('Statut')}>
                          <span className={`statut litige-${l.statut}`}>{libelleStatutLitige(o, l.statut)}</span>
                        </td>
                        <td data-label={t('Ouvert le')}>{o.dateHeure(l.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination page={d.page} taille={d.taille} total={d.total} aller={(p) => changer({ page: p })} />
            </>
          )
        }
      </Charge>
    </Garde>
  );
}
