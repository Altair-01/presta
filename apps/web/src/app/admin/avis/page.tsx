'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useOutils } from '@/components/Langue';
import { appeler, useLecture, type Page } from '../_lib/rpc';
import { useFiltres, useSaisieDifferee, ouNull } from '../_lib/url';
import { usePeut } from '../_lib/contexte';
import { Charge, Garde, Vide } from '../_composants/Etats';
import { Pagination } from '../_composants/Pagination';
import { Confirmation } from '../_composants/Confirmation';
import { messageErreur } from '../_composants/Elements';

type Ligne = {
  id: string; note: number; commentaire: string | null; created_at: string; reservation_id: string; masque_le: string | null;
  masque_motif: string | null; client_id: string; auteur: string | null; prestataire_id: string; prestataire_nom: string;
  nb_signalements: number;
};

/** Avis : jamais modifiés par l'équipe — masqués ou restaurés, avec un motif. */
export default function AvisAdmin() {
  const o = useOutils();
  const { t } = o;
  const peut = usePeut();
  const { valeurs, page, changer } = useFiltres(['q', 'note', 'statut', 'signales'] as const);
  const [saisie, setSaisie] = useSaisieDifferee(valeurs.q, (q) => changer({ q }));
  const lecture = useLecture<Page<Ligne>>('admin_avis', {
    recherche: ouNull(valeurs.q),
    note: valeurs.note ? Number(valeurs.note) : null,
    filtre_statut: ouNull(valeurs.statut),
    signales: valeurs.signales === '1',
    page,
    taille: 25,
  });
  const [action, setAction] = useState<{ avis: Ligne; masquer: boolean } | null>(null);

  return (
    <Garde permission="reviews.read">
      <div className="entete-page">
        <div className="pile">
          <h1>{t('Avis')}</h1>
          <p className="secondaire">{t('Un avis n’est jamais modifié par l’équipe : il peut être masqué, avec un motif, puis restauré.')}</p>
        </div>
      </div>
      <div className="filtres" role="search">
        <label className="champ large">
          {t('Rechercher')}
          <input className="saisie" type="search" value={saisie} onChange={(e) => setSaisie(e.target.value)} placeholder={t('Commentaire, auteur, prestataire')} />
        </label>
        <label className="champ">
          {t('Note')}
          <select className="saisie" value={valeurs.note} onChange={(e) => changer({ note: e.target.value })}>
            <option value="">{t('Toutes')}</option>
            {[5, 4, 3, 2, 1].map((n) => (
              <option key={n} value={n}>
                {n}/5
              </option>
            ))}
          </select>
        </label>
        <label className="champ">
          {t('État')}
          <select className="saisie" value={valeurs.statut} onChange={(e) => changer({ statut: e.target.value })}>
            <option value="">{t('Tous')}</option>
            <option value="visible">{t('Visibles')}</option>
            <option value="masque">{t('Masqués')}</option>
          </select>
        </label>
        <label className="bascule" style={{ alignSelf: 'center' }}>
          <input type="checkbox" checked={valeurs.signales === '1'} onChange={(e) => changer({ signales: e.target.checked ? '1' : null })} />
          <div>{t('Signalés seulement')}</div>
        </label>
      </div>
      <Charge {...lecture}>
        {(d) =>
          d.lignes.length === 0 ? (
            <Vide titre={t('Aucun avis')} texte={t('Aucun avis ne correspond à ces critères.')} />
          ) : (
            <>
              <div className="tableau-conteneur">
                <table className="tableau">
                  <thead>
                    <tr>
                      <th scope="col">{t('Avis')}</th>
                      <th scope="col">{t('Prestataire')}</th>
                      <th scope="col">{t('Auteur')}</th>
                      <th scope="col">{t('Date')}</th>
                      <th scope="col">{t('État')}</th>
                      <th scope="col">
                        <span className="visuellement-cache">{t('Actions')}</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.lignes.map((a) => (
                      <tr key={a.id}>
                        <td className="principal" data-label={t('Avis')}>
                          <strong className="laiton">{'★'.repeat(a.note)}</strong>
                          <span className="tertiaire">{'★'.repeat(5 - a.note)}</span>
                          {a.commentaire ? <div className="secondaire">« {a.commentaire} »</div> : null}
                          {a.nb_signalements ? <div className="erreur" role="alert">{t('{n} signalement(s)', { n: a.nb_signalements })}</div> : null}
                        </td>
                        <td data-label={t('Prestataire')}>
                          {peut('providers.read') ? (
                            <Link className="lien" href={`/admin/prestataires/${a.prestataire_id}`}>
                              {a.prestataire_nom}
                            </Link>
                          ) : (
                            a.prestataire_nom
                          )}
                        </td>
                        <td data-label={t('Auteur')}>{a.auteur ?? t('Compte supprimé')}</td>
                        <td data-label={t('Date')}>{o.dateCourte(a.created_at)}</td>
                        <td data-label={t('État')}>
                          {a.masque_le ? (
                            <>
                              <span className="statut annulee">{t('Masqué')}</span>
                              {a.masque_motif ? <div className="tertiaire">« {a.masque_motif} »</div> : null}
                            </>
                          ) : (
                            <span className="statut actif">{t('Visible')}</span>
                          )}
                        </td>
                        <td data-label={t('Actions')}>
                          {peut('reviews.manage') ? (
                            a.masque_le ? (
                              <button className="bouton vide petit" onClick={() => setAction({ avis: a, masquer: false })}>
                                {t('Restaurer')}
                              </button>
                            ) : (
                              <button className="bouton danger petit" onClick={() => setAction({ avis: a, masquer: true })}>
                                {t('Masquer')}
                              </button>
                            )
                          ) : null}
                        </td>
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
      {action ? (
        <Confirmation
          ouverte
          titre={action.masquer ? t('Masquer cet avis ?') : t('Restaurer cet avis ?')}
          texte={
            action.masquer
              ? t('Il n’apparaît plus sur la fiche et ne compte plus dans la note. Son auteur est prévenu. L’avis n’est ni modifié ni supprimé : il peut être restauré.')
              : t('L’avis réapparaît sur la fiche et compte de nouveau dans la note.')
          }
          libelleConfirmer={action.masquer ? t('Masquer') : t('Restaurer')}
          danger={action.masquer}
          raison="obligatoire"
          fermer={() => setAction(null)}
          executer={async (raison) => {
            const { error } = await appeler('admin_moderer_avis', { avis: action.avis.id, masquer: action.masquer, motif: raison });
            if (error) return messageErreur(o, error);
            lecture.recharger();
            return null;
          }}
        />
      ) : null}
    </Garde>
  );
}
