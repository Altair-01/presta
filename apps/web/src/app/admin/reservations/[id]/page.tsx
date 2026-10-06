'use client';
import { Fragment, use, useState } from 'react';
import Link from 'next/link';
import { useOutils } from '@/components/Langue';
import { libelleStatut } from '@/lib/reservations';
import { appeler, useLecture } from '../../_lib/rpc';
import { usePeut } from '../../_lib/contexte';
import { nombre } from '../../_lib/libelles';
import { Charge, Garde } from '../../_composants/Etats';
import { Confirmation } from '../../_composants/Confirmation';
import { Chronologie, messageErreur, Retour, StatutCompte, type EntreeJournal } from '../../_composants/Elements';
import { ClotureAdmin } from './Cloture';

type Detail = {
  reservation: {
    id: string; statut: string; acompte_statut: string; date_evenement: string; date_fin: string | null; heure_debut: string | null;
    duree_heures: number | null; type_creneau: string; lieu: string | null; nb_personnes: number | null; message: string | null;
    prestation_titre: string | null; prestation_mecanique: string | null; quantite: number | null; urgence: boolean;
    estimation_fcfa: number | null; estimation_max_fcfa: number | null; prix_convenu_fcfa: number | null; montant: number | null;
    created_at: string; updated_at: string; vue_le: string | null; reponse_attendue_avant: string;
    signalee_sans_reponse_le: string | null; terminee_le: string | null; serie_rang: number | null;
    reponses_libellees: { libelle: string; valeur: string }[] | null;
  };
  client: { id: string; nom: string | null; statut: string };
  prestataire: { id: string; nom: string; profil_id: string; statut: string };
  famille: string | null;
  metier: string | null;
  propositions: { id: string; total_fcfa: number; statut: string; created_at: string; valable_jusqu_au: string; repondue_le: string | null }[];
  avis: { note: number; commentaire: string | null; le: string } | null;
  conversation: { messages: number; dernier_le: string | null } | null;
  serie: { id: string; rang: number; date: string; statut: string }[] | null;
  journal: EntreeJournal[];
};

export default function ReservationAdmin({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const o = useOutils();
  const { t } = o;
  const peut = usePeut();
  const lecture = useLecture<Detail>('admin_reservation', { reservation: id });
  const [annuler, setAnnuler] = useState(false);
  const statutDevis = (s: string) =>
    ({ envoyee: t('Envoyé'), acceptee: t('Accepté'), refusee: t('Refusé'), remplacee: t('Remplacé') })[s] ?? s;

  return (
    <Garde permission={['bookings.read', 'payments.read']}>
      <Retour href="/admin/reservations" libelle={t('Réservations')} />
      <Charge {...lecture}>
        {({ reservation: r, client, prestataire, famille, metier, propositions, avis, conversation, serie, journal }) => {
          const moments: [string, string | null][] = [
            [t('Demande créée'), r.created_at],
            [t('Vue par le prestataire'), r.vue_le],
            [t('Réponse attendue avant'), r.statut === 'en_attente' ? r.reponse_attendue_avant : null],
            [t('Signalée sans réponse'), r.signalee_sans_reponse_le],
            [t('Terminée'), r.terminee_le],
            [t('Dernière modification'), r.updated_at],
          ];
          return (
            <>
              <div className="entete-page">
                <div className="pile">
                  <h1 className="chiffres">{t('Réservation #{n}', { n: r.id.slice(0, 8) })}</h1>
                  <p className="secondaire">
                    {r.prestation_titre ?? o.catalogue(metier)} · {o.catalogue(famille)}
                  </p>
                </div>
                <span className={`statut ${r.statut}`}>{libelleStatut(o, r.statut as never)}</span>
              </div>

              <div className="fiche-admin">
                <div className="pile large">
                  <section className="carte">
                    <h2>{t('Prestation')}</h2>
                    <dl className="proprietes">
                      <dt>{t('Date')}</dt>
                      <dd>
                        {o.dateCourte(r.date_evenement)}
                        {r.date_fin ? ` → ${o.dateCourte(r.date_fin)}` : ''}
                        {r.heure_debut ? ` · ${r.heure_debut.slice(0, 5)}` : ''}
                        {r.duree_heures ? ` · ${r.duree_heures} h` : ''}
                      </dd>
                      <dt>{t('Lieu')}</dt>
                      <dd>{r.lieu ?? '—'}</dd>
                      {r.nb_personnes ? (
                        <>
                          <dt>{t('Personnes')}</dt>
                          <dd>{nombre(o, r.nb_personnes)}</dd>
                        </>
                      ) : null}
                      {r.quantite ? (
                        <>
                          <dt>{t('Quantité')}</dt>
                          <dd>{nombre(o, r.quantite)}</dd>
                        </>
                      ) : null}
                      <dt>{t('Urgence')}</dt>
                      <dd>{r.urgence ? t('Oui') : t('Non')}</dd>
                      {(r.reponses_libellees ?? []).map((q) => (
                        <Fragment key={q.libelle}>
                          <dt>{o.modele(q.libelle)}</dt>
                          <dd>{o.modele(q.valeur)}</dd>
                        </Fragment>
                      ))}
                      {r.message ? (
                        <>
                          <dt>{t('Message de la demande')}</dt>
                          <dd>{r.message}</dd>
                        </>
                      ) : null}
                    </dl>
                  </section>

                  <section className="carte">
                    <h2>{t('Prix et paiement')}</h2>
                    <dl className="proprietes">
                      <dt>{t('Estimation')}</dt>
                      <dd>
                        {r.estimation_fcfa !== null ? o.fcfa(r.estimation_fcfa) : '—'}
                        {r.estimation_max_fcfa ? ` – ${o.fcfa(r.estimation_max_fcfa)}` : ''}
                      </dd>
                      <dt>{t('Prix convenu')}</dt>
                      <dd>{r.prix_convenu_fcfa !== null ? o.fcfa(r.prix_convenu_fcfa) : '—'}</dd>
                      <dt>{t('Acompte')}</dt>
                      <dd>
                        <span className={`statut ${r.acompte_statut}`}>
                          {r.acompte_statut === 'paye' ? t('Acompte déclaré payé') : t('Pas d’acompte déclaré')}
                        </span>
                      </dd>
                    </dl>
                    <p className="note-source">{t('Aucun paiement ne transite encore par la plateforme : ces montants sont déclaratifs.')}</p>
                    {propositions.length ? (
                      <>
                        <h3>{t('Devis')}</h3>
                        <ul className="chronologie">
                          {propositions.map((p) => (
                            <li key={p.id}>
                              <strong>
                                {o.fcfa(p.total_fcfa)} · {statutDevis(p.statut)}
                              </strong>
                              <span className="tertiaire">
                                {t('Envoyé le {date}', { date: o.dateHeure(p.created_at) })}
                                {p.repondue_le ? ` · ${t('Réponse le {date}', { date: o.dateHeure(p.repondue_le) })}` : ''}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </>
                    ) : null}
                  </section>

                  <section className="carte">
                    <h2>{t('Historique')}</h2>
                    <ul className="chronologie">
                      {moments
                        .filter(([, quand]) => quand)
                        .map(([quoi, quand]) => (
                          <li key={quoi}>
                            <strong>{quoi}</strong>
                            <span className="tertiaire">{o.dateHeure(quand as string)}</span>
                          </li>
                        ))}
                    </ul>
                    {serie?.length ? (
                      <>
                        <h3>{t('Série')}</h3>
                        <ul className="chronologie">
                          {serie.map((s) => (
                            <li key={s.id}>
                              {s.id === r.id ? (
                                <strong>{t('Date {rang} : {date} (celle-ci)', { rang: s.rang, date: o.dateCourte(s.date) })}</strong>
                              ) : (
                                <Link className="lien" href={`/admin/reservations/${s.id}`}>
                                  {t('Date {rang} : {date}', { rang: s.rang, date: o.dateCourte(s.date) })}
                                </Link>
                              )}
                              <span className="tertiaire">{libelleStatut(o, s.statut as never)}</span>
                            </li>
                          ))}
                        </ul>
                      </>
                    ) : null}
                  </section>

                  <ClotureAdmin id={r.id} statut={r.statut} apresDecision={lecture.recharger} />

                  {avis ? (
                    <section className="carte">
                      <h2>{t('Avis du client')}</h2>
                      <p>
                        <strong>{avis.note}/5</strong> · <span className="tertiaire">{o.dateHeure(avis.le)}</span>
                      </p>
                      {avis.commentaire ? <p className="secondaire">« {avis.commentaire} »</p> : null}
                    </section>
                  ) : null}
                </div>

                <aside>
                  <section className="carte">
                    <h2>{t('Parties')}</h2>
                    <dl className="proprietes">
                      <dt>{t('Client')}</dt>
                      <dd>
                        {peut('users.read') ? (
                          <Link className="lien" href={`/admin/utilisateurs/${client.id}`}>
                            {client.nom ?? t('Sans nom')}
                          </Link>
                        ) : (
                          client.nom
                        )}{' '}
                        {client.statut !== 'actif' ? <StatutCompte statut={client.statut} /> : null}
                      </dd>
                      <dt>{t('Prestataire')}</dt>
                      <dd>
                        {peut('providers.read') ? (
                          <Link className="lien" href={`/admin/prestataires/${prestataire.id}`}>
                            {prestataire.nom}
                          </Link>
                        ) : (
                          prestataire.nom
                        )}{' '}
                        {prestataire.statut !== 'actif' ? <StatutCompte statut={prestataire.statut} /> : null}
                      </dd>
                      <dt>{t('Conversation')}</dt>
                      <dd>
                        {conversation?.messages
                          ? t('{n} messages, le dernier le {date}', { n: conversation.messages, date: o.dateHeure(conversation.dernier_le as string) })
                          : t('Aucun message')}
                      </dd>
                    </dl>
                    <p className="note-source">{t('Le contenu des conversations est privé : l’équipe n’en voit que le nombre.')}</p>
                  </section>
                  {peut('bookings.manage') && (r.statut === 'en_attente' || r.statut === 'confirmee') ? (
                    <section className="carte">
                      <h2>{t('Actions')}</h2>
                      <button className="bouton danger petit" onClick={() => setAnnuler(true)}>
                        {t('Annuler la réservation')}
                      </button>
                    </section>
                  ) : null}
                  <section className="carte">
                    <h2>{t('Audit')}</h2>
                    <Chronologie entrees={journal} />
                  </section>
                </aside>
              </div>

              <Confirmation
                ouverte={annuler}
                titre={t('Annuler cette réservation ?')}
                texte={t('Le client et le prestataire sont prévenus par notification. L’annulation est définitive.')}
                libelleConfirmer={t('Annuler la réservation')}
                danger
                raison="obligatoire"
                fermer={() => setAnnuler(false)}
                executer={async (raison) => {
                  const { error } = await appeler('admin_annuler_reservation', { reservation: r.id, raison });
                  if (error) return messageErreur(o, error);
                  lecture.recharger();
                  return null;
                }}
              />
            </>
          );
        }}
      </Charge>
    </Garde>
  );
}
