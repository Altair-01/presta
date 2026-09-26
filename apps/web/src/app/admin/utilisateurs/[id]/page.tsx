'use client';
import { use, useState } from 'react';
import Link from 'next/link';
import { useOutils } from '@/components/Langue';
import { libelleStatut } from '@/lib/reservations';
import { appeler, useLecture } from '../../_lib/rpc';
import { libelleRoleMarche, nombre } from '../../_lib/libelles';
import { usePeut } from '../../_lib/contexte';
import { Charge, Garde } from '../../_composants/Etats';
import { ActionsCompte, Chronologie, messageErreur, Retour, StatutCompte, type EntreeJournal } from '../../_composants/Elements';

type Detail = {
  id: string; nom: string | null; role: string; statut: string; statut_motif: string | null; statut_depuis: string | null;
  inscrit_le: string; email: string; email_confirme: boolean; derniere_connexion: string | null; derniere_activite: string | null;
  sessions_ouvertes: number; telephone_renseigne: boolean;
  equipe: { role: string; libelle: string } | null;
  fiche: { id: string; nom: string; verifie: boolean } | null;
  stats: { reservations: number; terminees: number; annulees: number; depenses_declarees: number; avis_ecrits: number; favoris: number; conversations: number };
  reservations: { id: string; date: string; statut: string; prestataire: string; prestation: string | null; montant: number | null; cree_le: string }[];
  journal: EntreeJournal[];
};

/** Téléphone : affiché à la demande seulement, consultation tracée. */
function Telephone({ personne, renseigne }: { personne: string; renseigne: boolean }) {
  const o = useOutils();
  const { t } = o;
  const [tel, setTel] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  if (!renseigne) return <>{t('Non renseigné')}</>;
  if (tel) return <span className="chiffres">{tel}</span>;
  return (
    <>
      <button
        className="bouton discret"
        onClick={async () => {
          const { data, error } = await appeler<{ telephone: string | null }>('admin_contact', { personne });
          if (error) return setErreur(messageErreur(o, error));
          setTel(data?.telephone ?? t('Non renseigné'));
        }}
      >
        {t('Afficher (consultation tracée)')}
      </button>
      {erreur ? <span className="erreur">{erreur}</span> : null}
    </>
  );
}

export default function Utilisateur({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const o = useOutils();
  const { t } = o;
  const peut = usePeut();
  const lecture = useLecture<Detail>('admin_utilisateur', { personne: id });

  return (
    <Garde permission="users.read">
      <Retour href="/admin/utilisateurs" libelle={t('Utilisateurs')} />
      <Charge {...lecture}>
        {(u) => (
          <>
            <div className="entete-page">
              <div className="pile">
                <h1>{u.nom ?? t('Sans nom')}</h1>
                <p className="secondaire">
                  {libelleRoleMarche(o, u.role)}
                  {u.equipe ? ` · ${t('Équipe')} (${u.equipe.libelle})` : ''} · {t('Inscrit le {date}', { date: o.dateCourte(u.inscrit_le) })}
                </p>
              </div>
              <StatutCompte statut={u.statut} />
            </div>

            <div className="fiche-admin">
              <div className="pile large">
                {u.statut !== 'actif' ? (
                  <p className="bandeau-info">
                    {t('Depuis le {date}', { date: u.statut_depuis ? o.dateHeure(u.statut_depuis) : '—' })}
                    {u.statut_motif ? ` — « ${u.statut_motif} »` : ''}
                  </p>
                ) : null}

                <section className="carte">
                  <h2>{t('Profil')}</h2>
                  <dl className="proprietes">
                    <dt>{t('E-mail')}</dt>
                    <dd>
                      {u.email} {u.email_confirme ? '' : <span className="tertiaire">({t('non confirmé')})</span>}
                    </dd>
                    <dt>{t('Téléphone')}</dt>
                    <dd>
                      <Telephone personne={u.id} renseigne={u.telephone_renseigne} />
                    </dd>
                    <dt>{t('Dernière connexion')}</dt>
                    <dd>{u.derniere_connexion ? o.dateHeure(u.derniere_connexion) : '—'}</dd>
                    <dt>{t('Dernière activité')}</dt>
                    <dd>{u.derniere_activite ? o.dateHeure(u.derniere_activite) : '—'}</dd>
                    <dt>{t('Sessions ouvertes')}</dt>
                    <dd className="chiffres">{nombre(o, u.sessions_ouvertes)}</dd>
                    {u.fiche ? (
                      <>
                        <dt>{t('Fiche prestataire')}</dt>
                        <dd>
                          {peut('providers.read') ? (
                            <Link className="lien" href={`/admin/prestataires/${u.fiche.id}`}>
                              {u.fiche.nom}
                            </Link>
                          ) : (
                            u.fiche.nom
                          )}
                        </dd>
                      </>
                    ) : null}
                  </dl>
                </section>

                <section className="pile">
                  <h2>{t('Activité')}</h2>
                  <div className="indicateurs">
                    {[
                      [t('Réservations'), nombre(o, u.stats.reservations)],
                      [t('Terminées'), nombre(o, u.stats.terminees)],
                      [t('Annulées'), nombre(o, u.stats.annulees)],
                      [t('Dépenses déclarées'), o.fcfa(u.stats.depenses_declarees)],
                      [t('Avis écrits'), nombre(o, u.stats.avis_ecrits)],
                      [t('Conversations'), nombre(o, u.stats.conversations)],
                    ].map(([nom, valeur]) => (
                      <div key={nom} className="indicateur">
                        <span className="valeur">{valeur}</span>
                        <span className="nom">{nom}</span>
                      </div>
                    ))}
                  </div>
                  <p className="note-source">{t('Le contenu des conversations est privé : l’équipe n’en voit que le nombre.')}</p>
                </section>

                <section className="pile">
                  <div className="ligne entre">
                    <h2>{t('Réservations (client)')}</h2>
                    {peut('bookings.read') && u.stats.reservations > 0 ? (
                      <Link className="lien petit" href={`/admin/reservations?client=${u.id}`}>
                        {t('Tout voir')}
                      </Link>
                    ) : null}
                  </div>
                  {u.reservations.length === 0 ? (
                    <p className="secondaire">{t('Aucune réservation.')}</p>
                  ) : (
                    <div className="tableau-conteneur">
                      <table className="tableau">
                        <thead>
                          <tr>
                            <th scope="col">{t('Date')}</th>
                            <th scope="col">{t('Prestataire')}</th>
                            <th scope="col">{t('Statut')}</th>
                            <th scope="col" className="nombre">{t('Montant')}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {u.reservations.map((r) => (
                            <tr key={r.id}>
                              <td className="principal" data-label={t('Date')}>
                                {peut('bookings.read') ? (
                                  <Link className="lien-ligne" href={`/admin/reservations/${r.id}`}>
                                    {o.dateCourte(r.date)}
                                  </Link>
                                ) : (
                                  o.dateCourte(r.date)
                                )}
                              </td>
                              <td data-label={t('Prestataire')}>
                                {r.prestataire}
                                {r.prestation ? <div className="tertiaire">{r.prestation}</div> : null}
                              </td>
                              <td data-label={t('Statut')}>
                                <span className={`statut ${r.statut}`}>{libelleStatut(o, r.statut as never)}</span>
                              </td>
                              <td className="nombre" data-label={t('Montant')}>{r.montant !== null ? o.fcfa(r.montant) : '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </div>

              <aside>
                <section className="carte">
                  <h2>{t('Actions')}</h2>
                  <ActionsCompte personne={u.id} statut={u.statut} prestataire={!!u.fiche} apres={lecture.recharger} />
                  {!peut(u.fiche ? 'providers.suspend' : 'users.write') ? (
                    <p className="tertiaire">{t('Votre rôle ne permet pas d’agir sur ce compte.')}</p>
                  ) : null}
                </section>
                <section className="carte">
                  <h2>{t('Historique administratif')}</h2>
                  <Chronologie entrees={u.journal} />
                </section>
              </aside>
            </div>
          </>
        )}
      </Charge>
    </Garde>
  );
}
