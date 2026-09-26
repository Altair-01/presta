'use client';
import { use, useState } from 'react';
import Link from 'next/link';
import { useOutils } from '@/components/Langue';
import { appeler, useLecture } from '../../_lib/rpc';
import { usePeut } from '../../_lib/contexte';
import { libelleCible, libelleGravite, libelleMotif, libelleStatutSignalement } from '../../_lib/libelles';
import { Charge, Garde } from '../../_composants/Etats';
import { Confirmation } from '../../_composants/Confirmation';
import { ActionsCompte, Chronologie, messageErreur, Retour, StatutCompte, type EntreeJournal } from '../../_composants/Elements';

type Detail = {
  signalement: {
    id: string; created_at: string; cible_type: string; cible_id: string; cible: string | null; motif: string; details: string | null;
    extrait: string | null; gravite: string; statut: string; decision: string | null; traite_le: string | null;
  };
  auteur: { id: string; nom: string | null } | null;
  cible_profil: { id: string; nom: string | null; statut: string; role: string; fiche: string | null } | null;
  traite_par: string | null;
  avis: { id: string; note: number; masque: boolean; prestataire_id: string } | null;
  autres: { id: string; cree_le: string; motif: string; statut: string }[];
  journal: EntreeJournal[];
};

export default function Signalement({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const o = useOutils();
  const { t } = o;
  const peut = usePeut();
  const lecture = useLecture<Detail>('admin_signalement', { signalement: id });
  const [decision, setDecision] = useState<'en_cours' | 'traite' | 'rejete' | null>(null);
  const [gravite, setGravite] = useState<string>('');
  const [touteLaCible, setTouteLaCible] = useState(false);
  const [masquer, setMasquer] = useState(false);

  return (
    <Garde permission="moderation.read">
      <Retour href="/admin/moderation" libelle={t('Modération')} />
      <Charge {...lecture}>
        {({ signalement: s, auteur, cible_profil, traite_par, avis, autres, journal }) => (
          <>
            <div className="entete-page">
              <div className="pile">
                <h1>{libelleMotif(o, s.motif)}</h1>
                <p className="secondaire">
                  {libelleCible(o, s.cible_type)}
                  {s.cible ? ` · ${s.cible}` : ''} · {t('reçu le {date}', { date: o.dateHeure(s.created_at) })}
                </p>
              </div>
              <span className="ligne">
                <span className={`statut gravite-${s.gravite}`}>{libelleGravite(o, s.gravite)}</span>
                <span className={`statut sig-${s.statut}`}>{libelleStatutSignalement(o, s.statut)}</span>
              </span>
            </div>

            <div className="fiche-admin">
              <div className="pile large">
                <section className="carte">
                  <h2>{t('Élément signalé')}</h2>
                  {s.extrait ? <blockquote className="citation">{s.extrait}</blockquote> : <p className="secondaire">—</p>}
                  <p className="note-source">
                    {s.cible_type === 'message'
                      ? t('Seul ce message a été transmis par la personne qui l’a signalé. La conversation reste privée. Cette consultation est inscrite au journal.')
                      : t('Copie figée au moment du signalement.')}
                  </p>
                  {s.details ? (
                    <>
                      <h3>{t('Précisions de la personne qui signale')}</h3>
                      <p className="secondaire">{s.details}</p>
                    </>
                  ) : null}
                  <dl className="proprietes">
                    <dt>{t('Signalé par')}</dt>
                    <dd>
                      {auteur ? (
                        peut('users.read') ? (
                          <Link className="lien" href={`/admin/utilisateurs/${auteur.id}`}>
                            {auteur.nom ?? t('Sans nom')}
                          </Link>
                        ) : (
                          auteur.nom
                        )
                      ) : (
                        t('Compte supprimé')
                      )}
                    </dd>
                    {s.decision ? (
                      <>
                        <dt>{t('Décision')}</dt>
                        <dd>
                          « {s.decision} »{traite_par ? ` — ${traite_par}` : ''}
                          {s.traite_le ? `, ${o.dateHeure(s.traite_le)}` : ''}
                        </dd>
                      </>
                    ) : null}
                  </dl>
                </section>

                {cible_profil ? (
                  <section className="carte">
                    <h2>{t('Personne visée')}</h2>
                    <div className="ligne entre">
                      <span>
                        {peut('users.read') ? (
                          <Link className="lien" href={`/admin/utilisateurs/${cible_profil.id}`}>
                            {cible_profil.nom ?? t('Sans nom')}
                          </Link>
                        ) : (
                          cible_profil.nom
                        )}
                        {cible_profil.fiche && peut('providers.read') ? (
                          <>
                            {' · '}
                            <Link className="lien" href={`/admin/prestataires/${cible_profil.fiche}`}>
                              {t('Fiche prestataire')}
                            </Link>
                          </>
                        ) : null}
                      </span>
                      <StatutCompte statut={cible_profil.statut} />
                    </div>
                    <ActionsCompte personne={cible_profil.id} statut={cible_profil.statut} prestataire={!!cible_profil.fiche} apres={lecture.recharger} />
                  </section>
                ) : null}

                {avis ? (
                  <section className="carte">
                    <h2>{t('Avis concerné')}</h2>
                    <p>
                      {avis.note}/5 · {avis.masque ? t('masqué') : t('visible')}
                    </p>
                    {peut('reviews.manage') && !avis.masque ? (
                      <button className="bouton danger petit" onClick={() => setMasquer(true)}>
                        {t('Masquer cet avis')}
                      </button>
                    ) : null}
                  </section>
                ) : null}

                {autres.length ? (
                  <section className="carte">
                    <h2>{t('Autres signalements liés')}</h2>
                    <ul className="chronologie">
                      {autres.map((a) => (
                        <li key={a.id}>
                          <Link className="lien" href={`/admin/moderation/${a.id}`}>
                            {libelleMotif(o, a.motif)}
                          </Link>
                          <span className="tertiaire">
                            {o.dateHeure(a.cree_le)} · {libelleStatutSignalement(o, a.statut)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </section>
                ) : null}
              </div>

              <aside>
                {peut('moderation.manage') ? (
                  <section className="carte">
                    <h2>{t('Traitement')}</h2>
                    <label className="champ">
                      {t('Gravité')}
                      <select className="saisie" value={gravite || s.gravite} onChange={(e) => setGravite(e.target.value)}>
                        {['critique', 'haute', 'moyenne', 'faible'].map((g) => (
                          <option key={g} value={g}>
                            {libelleGravite(o, g)}
                          </option>
                        ))}
                      </select>
                    </label>
                    {autres.some((a) => a.statut === 'ouvert' || a.statut === 'en_cours') ? (
                      <label className="bascule">
                        <input type="checkbox" checked={touteLaCible} onChange={(e) => setTouteLaCible(e.target.checked)} />
                        <div className="petit">{t('Appliquer aux autres signalements ouverts sur le même élément')}</div>
                      </label>
                    ) : null}
                    <div className="ligne">
                      {s.statut === 'ouvert' ? (
                        <button className="bouton vide petit" onClick={() => setDecision('en_cours')}>
                          {t('Prendre en charge')}
                        </button>
                      ) : null}
                      {s.statut === 'ouvert' || s.statut === 'en_cours' ? (
                        <>
                          <button className="bouton plein petit" onClick={() => setDecision('traite')}>
                            {t('Marquer traité')}
                          </button>
                          <button className="bouton vide petit" onClick={() => setDecision('rejete')}>
                            {t('Rejeter')}
                          </button>
                        </>
                      ) : null}
                    </div>
                  </section>
                ) : (
                  <p className="tertiaire">{t('Votre rôle permet de consulter, pas de traiter.')}</p>
                )}
                <section className="carte">
                  <h2>{t('Historique administratif')}</h2>
                  <Chronologie entrees={journal} />
                </section>
              </aside>
            </div>

            {decision ? (
              <Confirmation
                ouverte
                titre={
                  decision === 'en_cours' ? t('Prendre en charge ce signalement ?') : decision === 'traite' ? t('Marquer ce signalement comme traité ?') : t('Rejeter ce signalement ?')
                }
                texte={
                  decision === 'en_cours'
                    ? t('Il passe « En cours » : vos collègues voient qu’il est suivi.')
                    : t('Indiquez la décision prise (action sur le compte, avis masqué, aucune suite…). Elle est conservée au journal.')
                }
                libelleConfirmer={t('Confirmer')}
                raison={decision === 'en_cours' ? 'facultative' : 'obligatoire'}
                fermer={() => setDecision(null)}
                executer={async (raison) => {
                  const { error } = await appeler('admin_traiter_signalement', {
                    signalement: s.id,
                    statut: decision,
                    decision: raison || null,
                    gravite: gravite || null,
                    toute_la_cible: touteLaCible,
                  });
                  if (error) return messageErreur(o, error);
                  lecture.recharger();
                  return null;
                }}
              />
            ) : null}
            {avis ? (
              <Confirmation
                ouverte={masquer}
                titre={t('Masquer cet avis ?')}
                texte={t('Il n’apparaît plus sur la fiche et ne compte plus dans la note. Son auteur est prévenu. L’avis n’est ni modifié ni supprimé : il peut être restauré.')}
                libelleConfirmer={t('Masquer')}
                danger
                raison="obligatoire"
                fermer={() => setMasquer(false)}
                executer={async (raison) => {
                  const { error } = await appeler('admin_moderer_avis', { avis: avis.id, masquer: true, motif: raison });
                  if (error) return messageErreur(o, error);
                  lecture.recharger();
                  return null;
                }}
              />
            ) : null}
          </>
        )}
      </Charge>
    </Garde>
  );
}
