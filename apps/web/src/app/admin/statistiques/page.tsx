'use client';
import Link from 'next/link';
import { useOutils } from '@/components/Langue';
import { useLecture } from '../_lib/rpc';
import { useFiltres } from '../_lib/url';
import { bornes } from '../_lib/periode';
import { nombre, pourcent } from '../_lib/libelles';
import { Charge, Garde } from '../_composants/Etats';
import { ChoixPeriode } from '../_composants/ChoixPeriode';
import { Repartition } from '../_composants/Graphiques';

type Stats = {
  inscriptions: { clients: number; prestataires: number };
  conversations: { ouvertes: number; avec_demande: number };
  clients: { avec_reservation: number; recurrents: number };
  reservations_par_statut: Record<string, number>;
  annulations_equipe: number;
  par_famille: { famille: string; demandes: number; confirmees: number; volume: number }[];
  par_region: { region: string; demandes: number; volume: number }[];
  meilleurs_prestataires: { id: string; nom: string; terminees: number; volume: number }[];
  avis: { nombre: number; moyenne: number | null };
};

function Mesure({ nom, valeur, definition }: { nom: string; valeur: string; definition: string }) {
  return (
    <div className="indicateur">
      <span className="valeur">{valeur}</span>
      <span className="nom">{nom}</span>
      <span className="definition">{definition}</span>
    </div>
  );
}

/** Statistiques : chaque indicateur donne sa définition ; ceux qu'aucune donnée ne permet de calculer sont listés comme tels. */
export default function Statistiques() {
  const o = useOutils();
  const { t } = o;
  const { valeurs, changer } = useFiltres(['periode', 'du', 'au'] as const);
  const b = bornes(valeurs.periode || '30j', valeurs.du, valeurs.au);
  const lecture = useLecture<Stats>('admin_statistiques', b);
  return (
    <Garde permission="analytics.read">
      <div className="entete-page">
        <div className="pile">
          <h1>{t('Statistiques')}</h1>
          <p className="secondaire">{t('Source : base de données de la plateforme. Montants déclaratifs.')}</p>
        </div>
      </div>
      <ChoixPeriode periode={valeurs.periode || '30j'} du={b.du} au={b.au} personnalisee={!!valeurs.du} changer={changer} />
      <Charge {...lecture}>
        {(d) => {
          const total = Object.values(d.reservations_par_statut).reduce((a, n) => a + n, 0);
          const s = (k: string) => d.reservations_par_statut[k] ?? 0;
          return (
            <>
              <section className="pile">
                <h2>{t('Acquisition et conversion')}</h2>
                <div className="indicateurs">
                  <Mesure nom={t('Nouveaux clients')} valeur={nombre(o, d.inscriptions.clients)} definition={t('Comptes client créés sur la période')} />
                  <Mesure nom={t('Nouveaux prestataires')} valeur={nombre(o, d.inscriptions.prestataires)} definition={t('Comptes prestataire créés sur la période')} />
                  <Mesure
                    nom={t('Conversation → demande')}
                    valeur={d.conversations.ouvertes ? pourcent(o, d.conversations.avec_demande / d.conversations.ouvertes) : '—'}
                    definition={t('Conversations ouvertes sur la période ayant abouti à une demande ({n} / {total})', { n: d.conversations.avec_demande, total: d.conversations.ouvertes })}
                  />
                  <Mesure
                    nom={t('Demande → confirmation')}
                    valeur={total ? pourcent(o, (s('confirmee') + s('terminee')) / total) : '—'}
                    definition={t('Demandes de la période confirmées ou terminées ({n} / {total})', { n: s('confirmee') + s('terminee'), total })}
                  />
                  <Mesure
                    nom={t('Clients récurrents')}
                    valeur={d.clients.avec_reservation ? pourcent(o, d.clients.recurrents / d.clients.avec_reservation) : '—'}
                    definition={t('Clients ayant fait 2 demandes ou plus sur la période ({n} / {total})', { n: d.clients.recurrents, total: d.clients.avec_reservation })}
                  />
                </div>
              </section>
              <section className="pile">
                <h2>{t('Réservations')}</h2>
                <div className="indicateurs">
                  <Mesure nom={t('Demandes')} valeur={nombre(o, total)} definition={t('Créées sur la période')} />
                  <Mesure nom={t('Refusées')} valeur={total ? pourcent(o, s('refusee') / total) : '—'} definition={t('{n} demandes refusées par le prestataire', { n: s('refusee') })} />
                  <Mesure nom={t('Annulées')} valeur={total ? pourcent(o, s('annulee') / total) : '—'} definition={t('{n} annulées, dont {e} par l’équipe', { n: s('annulee'), e: d.annulations_equipe })} />
                  <Mesure nom={t('Avis')} valeur={nombre(o, d.avis.nombre)} definition={d.avis.moyenne !== null ? t('Note moyenne {note}/5 (avis visibles)', { note: d.avis.moyenne }) : t('Aucun avis sur la période')} />
                </div>
              </section>
              <div className="graphiques">
                <Repartition titre={t('Demandes par famille de métiers')} points={d.par_famille.map((f) => ({ etiquette: o.catalogue(f.famille), valeur: f.demandes }))} />
                <Repartition titre={t('Demandes par région')} points={d.par_region.map((r) => ({ etiquette: r.region, valeur: r.demandes }))} />
              </div>
              <section className="pile">
                <h2>{t('Volume déclaré par famille')}</h2>
                {d.par_famille.length === 0 ? (
                  <p className="secondaire">{t('Aucune donnée sur la période.')}</p>
                ) : (
                  <div className="tableau-conteneur">
                    <table className="tableau">
                      <thead>
                        <tr>
                          <th scope="col">{t('Famille')}</th>
                          <th scope="col" className="nombre">{t('Demandes')}</th>
                          <th scope="col" className="nombre">{t('Confirmées')}</th>
                          <th scope="col" className="nombre">{t('Volume déclaré')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {d.par_famille.map((f) => (
                          <tr key={f.famille}>
                            <td className="principal" data-label={t('Famille')}>{o.catalogue(f.famille)}</td>
                            <td className="nombre" data-label={t('Demandes')}>{nombre(o, f.demandes)}</td>
                            <td className="nombre" data-label={t('Confirmées')}>{nombre(o, f.confirmees)}</td>
                            <td className="nombre" data-label={t('Volume déclaré')}>{o.fcfa(f.volume)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
              <section className="pile">
                <h2>{t('Prestataires les plus actifs')}</h2>
                {d.meilleurs_prestataires.length === 0 ? (
                  <p className="secondaire">{t('Aucune prestation terminée sur la période.')}</p>
                ) : (
                  <ol className="chronologie">
                    {d.meilleurs_prestataires.map((p) => (
                      <li key={p.id}>
                        <Link className="lien" href={`/admin/prestataires/${p.id}`}>
                          {p.nom}
                        </Link>
                        <span className="tertiaire">{t('{n} prestations terminées · {montant}', { n: p.terminees, montant: o.fcfa(p.volume) })}</span>
                      </li>
                    ))}
                  </ol>
                )}
              </section>
              <section className="carte">
                <h2>{t('Indicateurs non disponibles')}</h2>
                <ul className="petit secondaire" style={{ margin: 0, paddingLeft: 18 }}>
                  <li>{t('Chiffre d’affaires, commissions, remboursements : aucun paiement ne transite encore par la plateforme.')}</li>
                  <li>{t('Conversion recherche → demande : les recherches ne sont pas enregistrées.')}</li>
                  <li>{t('Délai de réponse des prestataires : l’heure de la réponse n’est pas enregistrée.')}</li>
                  <li>{t('Rétention dans le temps (cohortes) : trop peu d’historique pour être significative.')}</li>
                </ul>
              </section>
            </>
          );
        }}
      </Charge>
    </Garde>
  );
}
