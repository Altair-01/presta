'use client';
import { Fragment, use, useState } from 'react';
import Link from 'next/link';
import type { Prestation } from '@presta/types';
import { useOutils } from '@/components/Langue';
import { dureeAffichee, prixAffiche, libelleForme } from '@/lib/outils';
import { supabaseNavigateur } from '@/lib/supabase/client';
import { estPdf } from '@/lib/client/medias';
import { appeler, useLecture, type Page } from '../../_lib/rpc';
import { useFiltres } from '../../_lib/url';
import { usePeut } from '../../_lib/contexte';
import { libellePiece, nombre } from '../../_lib/libelles';
import { Charge, Garde, Vide } from '../../_composants/Etats';
import { Onglets } from '../../_composants/Onglets';
import { Confirmation } from '../../_composants/Confirmation';
import { Pagination } from '../../_composants/Pagination';
import { ListeReservations } from '../../_composants/ListeReservations';
import { ActionsCompte, Chronologie, messageErreur, Retour, StatutCompte, StatutVerification, type EntreeJournal } from '../../_composants/Elements';

type Detail = {
  fiche: {
    id: string; profil_id: string; nom_entreprise: string; description: string | null; ville: string | null; quartier: string | null;
    zones_intervention: string[]; photos: string[]; a_partir_de_fcfa: number | null; verifie: boolean; verifie_at: string | null;
    capacite: number; created_at: string; updated_at: string;
  };
  metier: string; famille: string | null; region_nom: string | null;
  titulaire: { id: string; nom: string | null; email: string; statut: string; statut_motif: string | null; statut_depuis: string | null; inscrit_le: string; derniere_connexion: string | null; equipe: boolean };
  verification: {
    statut: string; motif_refus: string | null; soumise_le: string | null; examinee_le: string | null; examinee_par: string | null;
    identite_piece: string | null; identite_mode: string | null; pieces_effacees_le: string | null;
  } | null;
  pieces: { id: string; type: string; chemin: string; depose_le: string }[];
  prestations: (Prestation & { nb_options: number })[];
  disponibilites: { jour: number; debut: string; fin: string }[];
  stats: {
    reservations: number; en_attente: number; confirmees: number; terminees: number; refusees: number; annulees: number;
    sans_reponse: number; clients: number; revenus_declares: number; revenus_30j: number; note: number | null; nb_avis: number;
  };
  avis: { id: string; note: number; commentaire: string | null; le: string; auteur: string; reservation: string }[];
  journal: EntreeJournal[];
};

/** Une pièce du dossier : ouverte à la demande, consultation tracée, lien valable une minute. */
function Piece({ piece }: { piece: Detail['pieces'][number] }) {
  const o = useOutils();
  const { t } = o;
  const [url, setUrl] = useState<string | null>(null);
  const [pdf, setPdf] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  async function ouvrir() {
    const { data: chemin, error } = await appeler<string>('admin_consulter_piece', { piece: piece.id });
    if (error || !chemin) return setErreur(messageErreur(o, error));
    const { data, error: e } = await supabaseNavigateur().storage.from('verifications').createSignedUrl(chemin, 60);
    if (e || !data) return setErreur(t('Pièce inaccessible.'));
    setPdf(estPdf(chemin));
    setUrl(data.signedUrl);
  }
  return (
    <div className="carte cadre">
      <div className="ligne entre">
        <strong>{libellePiece(o, piece.type)}</strong>
        <span className="tertiaire">{o.dateHeure(piece.depose_le)}</span>
      </div>
      {url && pdf ? (
        // Un PDF s'ouvre à côté : la politique du site interdit les cadres.
        <a className="piece-document" href={url} target="_blank" rel="noreferrer" style={{ justifySelf: 'start' }}>
          {t('Document PDF : ouvrir')} ↗
        </a>
      ) : url ? (
        // URL signée d'une heure : pas d'optimiseur d'images pour une pièce privée.
        // oxlint-disable-next-line nextjs/no-img-element
        <img src={url} alt={libellePiece(o, piece.type)} style={{ borderRadius: 12, maxHeight: 520, maxWidth: '100%', objectFit: 'contain' }} />
      ) : (
        <button className="bouton vide petit" style={{ justifySelf: 'start', alignSelf: 'end' }} onClick={ouvrir}>
          {t('Afficher (consultation tracée)')}
        </button>
      )}
      {erreur ? <p className="erreur" role="alert">{erreur}</p> : null}
    </div>
  );
}

/**
 * Efface du stockage les fichiers que la base a retirés (pièces d'identité après décision ou
 * 30 jours). Sans incidence si rien n'attend : on l'appelle après chaque décision.
 */
async function purgerFichiers() {
  await supabaseNavigateur().functions.invoke('admin-actions', { body: { action: 'purger_fichiers' } }).catch(() => null);
}

/**
 * Décision sur un dossier soumis : valider (en disant comment l'identité a été contrôlée —
 * l'attestation qui reste une fois les pièces effacées), ou demander une correction motivée.
 */
/** Libellé d'une nature de pièce d'identité. */
function libelleNature(t: (x: string) => string, nature: string | null | undefined) {
  const libelles: Record<string, string> = {
    cni: t('Carte d’identité'),
    carte_cedeao: t('Carte CEDEAO'),
    passeport: t('Passeport'),
    permis: t('Permis de conduire'),
    autre: t('Autre'),
  };
  return nature ? libelles[nature] ?? nature : null;
}

function Decision({ fiche, declaree, apres }: { fiche: string; declaree: string | null; apres: () => void }) {
  const o = useOutils();
  const { t } = o;
  const [choix, setChoix] = useState<'valider' | 'corriger' | null>(null);
  const [mode, setMode] = useState<'document' | 'telephone' | 'visio'>('document');
  // Vide : la nature déclarée par le prestataire à l'envoi du dossier.
  const [piece, setPiece] = useState<string>('');
  async function executer(raison: string) {
    const { error } = await appeler('examiner_verification', {
      prestataire: fiche,
      valider: choix === 'valider',
      motif: choix === 'corriger' ? raison : null,
      mode: choix === 'valider' ? mode : null,
      piece: choix === 'valider' && piece ? piece : null,
    });
    if (error) return messageErreur(o, error);
    await purgerFichiers();
    apres();
    return null;
  }
  return (
    <>
      <div className="ligne">
        <label className="champ">
          {t('Identité contrôlée')}
          <select className="saisie" value={mode} onChange={(e) => setMode(e.target.value as typeof mode)}>
            <option value="document">{t('Sur la pièce déposée')}</option>
            <option value="telephone">{t('Par téléphone')}</option>
            <option value="visio">{t('Par appel vidéo (sans enregistrement)')}</option>
          </select>
        </label>
        <label className="champ">
          {t('Type de pièce')}
          <select className="saisie" value={piece} onChange={(e) => setPiece(e.target.value)}>
            <option value="">
              {declaree
                ? t('Déclarée : {piece}', { piece: libelleNature(t, declaree) ?? '' })
                : t('Non déclarée (version ancienne de l’appli)')}
            </option>
            <option value="cni">{t('Carte d’identité')}</option>
            <option value="carte_cedeao">{t('Carte CEDEAO')}</option>
            <option value="passeport">{t('Passeport')}</option>
            <option value="permis">{t('Permis de conduire')}</option>
            <option value="autre">{t('Autre')}</option>
          </select>
        </label>
      </div>
      <div className="ligne">
        <button className="bouton plein petit" onClick={() => setChoix('valider')}>
          {t('Valider le dossier')}
        </button>
        <button className="bouton vide petit" onClick={() => setChoix('corriger')}>
          {t('Demander une correction')}
        </button>
      </div>
      {choix ? (
        <Confirmation
          ouverte
          titre={choix === 'valider' ? t('Valider ce prestataire ?') : t('Demander une correction ?')}
          texte={
            choix === 'valider'
              ? t('La fiche reçoit le badge vérifié et devient visible des clients. Le prestataire est prévenu. Les pièces d’identité sont effacées ; seule l’attestation reste.')
              : t('Le prestataire reçoit votre message, corrige son dossier et le renvoie. La fiche reste invisible en attendant. Rien n’est supprimé : il complète seulement ce qui manque.')
          }
          libelleConfirmer={choix === 'valider' ? t('Valider') : t('Envoyer la demande')}
          raison={choix === 'corriger' ? 'obligatoire' : undefined}
          executer={executer}
          fermer={() => setChoix(null)}
        />
      ) : null}
    </>
  );
}

/**
 * NINEA et RCCM : lisibles par l'équipe seule, sur demande (chaque lecture est journalisée).
 * Vérifiés, ils ouvriront l'acompte en ligne au prestataire.
 */
function Entreprise({ fiche }: { fiche: string }) {
  const o = useOutils();
  const { t } = o;
  const peut = usePeut();
  const [donnees, setDonnees] = useState<{ ninea: string | null; rccm: string | null; verifie_le: string | null } | null | undefined>(undefined);
  const [erreur, setErreur] = useState<string | null>(null);
  async function lire() {
    const { data, error } = await appeler<{ ninea: string | null; rccm: string | null; verifie_le: string | null } | null>('admin_entreprise', { prestataire: fiche });
    if (error) return setErreur(messageErreur(o, error));
    setDonnees(data);
  }
  async function verifier(valide: boolean) {
    const { error } = await appeler('admin_verifier_entreprise', { prestataire: fiche, valide });
    if (error) return setErreur(messageErreur(o, error));
    await lire();
  }
  return (
    <section className="carte">
      <h2>{t('NINEA et RCCM')}</h2>
      {donnees === undefined ? (
        <button className="bouton vide petit" onClick={lire}>
          {t('Afficher (consultation tracée)')}
        </button>
      ) : donnees === null ? (
        <p className="secondaire">{t('Aucun numéro déclaré : pas d’acompte en ligne pour ce prestataire.')}</p>
      ) : (
        <>
          <dl className="proprietes">
            <dt>NINEA</dt>
            <dd>{donnees.ninea ?? '—'}</dd>
            <dt>RCCM</dt>
            <dd>{donnees.rccm ?? '—'}</dd>
            <dt>{t('Vérifié')}</dt>
            <dd>{donnees.verifie_le ? o.dateHeure(donnees.verifie_le) : t('Non')}</dd>
          </dl>
          {peut('providers.validate') ? (
            donnees.verifie_le ? (
              <button className="bouton vide petit" onClick={() => verifier(false)}>
                {t('Retirer la vérification')}
              </button>
            ) : (
              <button className="bouton vide petit" onClick={() => verifier(true)}>
                {t('Marquer comme vérifié')}
              </button>
            )
          ) : null}
        </>
      )}
      {erreur ? <p className="erreur" role="alert">{erreur}</p> : null}
    </section>
  );
}

function Clients({ fiche }: { fiche: string }) {
  const o = useOutils();
  const { t } = o;
  const [page, setPage] = useState(1);
  const lecture = useLecture<Page<{ id: string; nom: string | null; reservations: number; derniere_date: string; montant_declare: number }>>(
    'admin_clients_du_prestataire',
    { fiche, page, taille: 25 },
  );
  return (
    <Charge {...lecture}>
      {(d) =>
        d.lignes.length === 0 ? (
          <Vide titre={t('Aucun client')} />
        ) : (
          <>
            <div className="tableau-conteneur">
              <table className="tableau">
                <thead>
                  <tr>
                    <th scope="col">{t('Client')}</th>
                    <th scope="col" className="nombre">{t('Réservations')}</th>
                    <th scope="col">{t('Dernière date')}</th>
                    <th scope="col" className="nombre">{t('Montant déclaré')}</th>
                  </tr>
                </thead>
                <tbody>
                  {d.lignes.map((c) => (
                    <tr key={c.id}>
                      <td className="principal" data-label={t('Client')}>
                        <Link className="lien-ligne" href={`/admin/utilisateurs/${c.id}`}>
                          {c.nom ?? t('Sans nom')}
                        </Link>
                      </td>
                      <td className="nombre" data-label={t('Réservations')}>{nombre(o, c.reservations)}</td>
                      <td data-label={t('Dernière date')}>{o.dateCourte(c.derniere_date)}</td>
                      <td className="nombre" data-label={t('Montant déclaré')}>{o.fcfa(c.montant_declare)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={d.page} taille={d.taille} total={d.total} aller={setPage} />
          </>
        )
      }
    </Charge>
  );
}

export default function PrestataireAdmin({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const o = useOutils();
  const { t } = o;
  const peut = usePeut();
  const { valeurs, page, changer } = useFiltres(['onglet'] as const);
  const lecture = useLecture<Detail>('admin_prestataire', { fiche: id });
  const onglet = valeurs.onglet || 'apercu';
  const JOURS = [t('Lundi'), t('Mardi'), t('Mercredi'), t('Jeudi'), t('Vendredi'), t('Samedi'), t('Dimanche')];
  const mecanique = (m: string) =>
    ({ instantanee: t('Réservation directe'), demande: t('Sur demande'), devis: t('Sur devis') })[m] ?? m;

  return (
    <Garde permission="providers.read">
      <Retour href="/admin/prestataires" libelle={t('Prestataires')} />
      <Charge {...lecture}>
        {(d) => (
          <>
            <div className="entete-page">
              <div className="pile">
                <h1>{d.fiche.nom_entreprise}</h1>
                <p className="secondaire">
                  {o.catalogue(d.metier)}
                  {d.famille ? ` · ${o.catalogue(d.famille)}` : ''} · {[d.fiche.quartier, d.fiche.ville, d.region_nom].filter(Boolean).join(', ')}
                </p>
              </div>
              <span className="ligne">
                <StatutVerification statut={d.verification?.statut ?? null} verifie={d.fiche.verifie} />
                <StatutCompte statut={d.titulaire.statut} />
              </span>
            </div>

            {d.verification?.statut === 'soumise' ? (
              <div className="bandeau-info pile">
                <strong>{t('Dossier à examiner, envoyé le {date}', { date: d.verification.soumise_le ? o.dateHeure(d.verification.soumise_le) : '—' })}</strong>
                <span>{t('Vérifiez la fiche, les prestations et les pièces (onglet Documents) avant de décider.')}</span>
                {peut('providers.validate') ? (
                  <Decision fiche={d.fiche.id} declaree={d.verification?.identite_piece ?? null} apres={lecture.recharger} />
                ) : (
                  <span className="tertiaire">{t('Votre rôle ne permet pas de valider un dossier.')}</span>
                )}
              </div>
            ) : null}

            <Onglets
              actif={onglet}
              choisir={(cle) => changer({ onglet: cle === 'apercu' ? null : cle })}
              onglets={[
                { cle: 'apercu', libelle: t('Vue d’ensemble') },
                { cle: 'fiche', libelle: t('Fiche') },
                { cle: 'prestations', libelle: t('Prestations ({n})', { n: d.prestations.length }) },
                { cle: 'disponibilites', libelle: t('Disponibilités') },
                { cle: 'reservations', libelle: t('Réservations ({n})', { n: d.stats.reservations }) },
                { cle: 'clients', libelle: t('Clients ({n})', { n: d.stats.clients }) },
                { cle: 'avis', libelle: t('Avis ({n})', { n: d.stats.nb_avis }) },
                { cle: 'revenus', libelle: t('Revenus') },
                { cle: 'documents', libelle: t('Documents ({n})', { n: d.pieces.length }) },
                { cle: 'activite', libelle: t('Activité') },
              ]}
            />

            <div role="tabpanel" aria-labelledby={`onglet-${onglet}`} className="pile large">
              {onglet === 'apercu' ? (
                <div className="fiche-admin">
                  <div className="pile large">
                    <div className="indicateurs">
                      {[
                        [t('Réservations'), nombre(o, d.stats.reservations)],
                        [t('En attente'), nombre(o, d.stats.en_attente)],
                        [t('Confirmées'), nombre(o, d.stats.confirmees)],
                        [t('Terminées'), nombre(o, d.stats.terminees)],
                        [t('Refusées'), nombre(o, d.stats.refusees)],
                        [t('Sans réponse 48 h'), nombre(o, d.stats.sans_reponse)],
                        [t('Note'), d.stats.note !== null ? `${d.stats.note}/5` : '—'],
                        [t('Revenus déclarés'), o.fcfa(d.stats.revenus_declares)],
                      ].map(([nom, valeur]) => (
                        <div key={nom} className="indicateur">
                          <span className="valeur">{valeur}</span>
                          <span className="nom">{nom}</span>
                        </div>
                      ))}
                    </div>
                    <section className="carte">
                      <h2>{t('Titulaire')}</h2>
                      <dl className="proprietes">
                        <dt>{t('Nom')}</dt>
                        <dd>
                          {peut('users.read') ? (
                            <Link className="lien" href={`/admin/utilisateurs/${d.titulaire.id}`}>
                              {d.titulaire.nom ?? t('Sans nom')}
                            </Link>
                          ) : (
                            d.titulaire.nom
                          )}
                        </dd>
                        <dt>{t('E-mail')}</dt>
                        <dd>{d.titulaire.email}</dd>
                        <dt>{t('Inscription')}</dt>
                        <dd>{o.dateCourte(d.titulaire.inscrit_le)}</dd>
                        <dt>{t('Dernière connexion')}</dt>
                        <dd>{d.titulaire.derniere_connexion ? o.dateHeure(d.titulaire.derniere_connexion) : '—'}</dd>
                        <dt>{t('Vérifiée le')}</dt>
                        <dd>{d.fiche.verifie_at ? o.dateHeure(d.fiche.verifie_at) : '—'}</dd>
                        {d.verification?.examinee_par ? (
                          <>
                            <dt>{t('Dernier examen')}</dt>
                            <dd>
                              {d.verification.examinee_par}
                              {d.verification.examinee_le ? ` · ${o.dateHeure(d.verification.examinee_le)}` : ''}
                            </dd>
                          </>
                        ) : null}
                        {d.verification?.motif_refus ? (
                          <>
                            <dt>{t('Correction demandée')}</dt>
                            <dd>« {d.verification.motif_refus} »</dd>
                          </>
                        ) : null}
                      </dl>
                    </section>
                  </div>
                  <aside>
                    <Entreprise fiche={d.fiche.id} />
                    <section className="carte">
                      <h2>{t('Compte')}</h2>
                      {d.titulaire.statut !== 'actif' && d.titulaire.statut_motif ? (
                        <p className="secondaire petit">« {d.titulaire.statut_motif} »</p>
                      ) : null}
                      <ActionsCompte personne={d.titulaire.id} statut={d.titulaire.statut} prestataire apres={lecture.recharger} />
                      {!peut('providers.suspend') ? <p className="tertiaire">{t('Votre rôle ne permet pas d’agir sur ce compte.')}</p> : null}
                    </section>
                  </aside>
                </div>
              ) : null}

              {onglet === 'fiche' ? (
                <section className="carte">
                  <dl className="proprietes">
                    <dt>{t('Description')}</dt>
                    <dd>{d.fiche.description ?? '—'}</dd>
                    <dt>{t('Zones d’intervention')}</dt>
                    <dd>{d.fiche.zones_intervention.length ? d.fiche.zones_intervention.join(', ') : '—'}</dd>
                    <dt>{t('À partir de')}</dt>
                    <dd>{d.fiche.a_partir_de_fcfa !== null ? o.fcfa(d.fiche.a_partir_de_fcfa) : '—'}</dd>
                    <dt>{t('Capacité')}</dt>
                    <dd>{t('{n} prestation(s) en même temps', { n: d.fiche.capacite })}</dd>
                    <dt>{t('Dernière modification')}</dt>
                    <dd>{o.dateHeure(d.fiche.updated_at)}</dd>
                  </dl>
                  {d.fiche.photos.length ? (
                    <div className="grille">
                      {d.fiche.photos.map((p) => (
                                        // oxlint-disable-next-line nextjs/no-img-element
                                        <img key={p} src={p} alt="" style={{ borderRadius: 12, aspectRatio: '4 / 3', objectFit: 'contain', background: 'var(--surface-haute)', width: '100%' }} />
                      ))}
                    </div>
                  ) : (
                    <p className="secondaire">{t('Aucune photo.')}</p>
                  )}
                </section>
              ) : null}

              {onglet === 'prestations' ? (
                d.prestations.length === 0 ? (
                  <Vide titre={t('Aucune prestation')} />
                ) : (
                  <div className="tableau-conteneur">
                    <table className="tableau">
                      <thead>
                        <tr>
                          <th scope="col">{t('Prestation')}</th>
                          <th scope="col">{t('Fonctionnement')}</th>
                          <th scope="col">{t('Prix')}</th>
                          <th scope="col">{t('Durée')}</th>
                          <th scope="col">{t('État')}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {d.prestations.map((p) => (
                          <tr key={p.id}>
                            <td className="principal" data-label={t('Prestation')}>
                              <strong>{p.titre}</strong>
                              <div className="tertiaire">
                                {libelleForme(o, p.forme)}
                                {p.nb_options ? ` · ${t('{n} options', { n: p.nb_options })}` : ''}
                                {p.accepte_urgence ? ` · ${t('Urgence')}` : ''}
                              </div>
                            </td>
                            <td data-label={t('Fonctionnement')}>{mecanique(p.mecanique)}</td>
                            <td data-label={t('Prix')}>{prixAffiche(o, p)}</td>
                            <td data-label={t('Durée')}>{dureeAffichee(o, p.duree_minutes) ?? '—'}</td>
                            <td data-label={t('État')}>{p.actif ? t('Active') : t('Désactivée')}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )
              ) : null}

              {onglet === 'disponibilites' ? (
                d.disponibilites.length === 0 ? (
                  <Vide titre={t('Aucun horaire déclaré')} texte={t('Le prestataire n’a pas encore renseigné ses horaires habituels.')} />
                ) : (
                  <section className="carte">
                    <dl className="proprietes">
                      {d.disponibilites.map((p, i) => (
                        <Fragment key={i}>
                          <dt>{JOURS[p.jour - 1]}</dt>
                          <dd className="chiffres">
                            {p.debut.slice(0, 5)} – {p.fin.slice(0, 5)}
                          </dd>
                        </Fragment>
                      ))}
                    </dl>
                  </section>
                )
              ) : null}

              {onglet === 'reservations' ? (
                <ListeReservations filtres={{ prestataire: d.fiche.id }} colonnes={['client']} page={page} aller={(p) => changer({ page: p })} />
              ) : null}

              {onglet === 'clients' ? <Clients fiche={d.fiche.id} /> : null}

              {onglet === 'avis' ? (
                d.avis.length === 0 ? (
                  <Vide titre={t('Aucun avis')} />
                ) : (
                  <ul className="chronologie">
                    {d.avis.map((a) => (
                      <li key={a.id}>
                        <strong>
                          {a.note}/5 · {a.auteur}
                        </strong>
                        <span className="tertiaire">{o.dateHeure(a.le)}</span>
                        {a.commentaire ? <span className="secondaire">« {a.commentaire} »</span> : null}
                      </li>
                    ))}
                  </ul>
                )
              ) : null}

              {onglet === 'revenus' ? (
                <>
                  <div className="indicateurs">
                    <div className="indicateur">
                      <span className="valeur">{o.fcfa(d.stats.revenus_declares)}</span>
                      <span className="nom">{t('Revenus déclarés (total)')}</span>
                    </div>
                    <div className="indicateur">
                      <span className="valeur">{o.fcfa(d.stats.revenus_30j)}</span>
                      <span className="nom">{t('Revenus déclarés (30 jours)')}</span>
                    </div>
                  </div>
                  <p className="note-source">
                    {t('Somme des prix convenus (sinon estimés) des prestations terminées. Aucun paiement ne transite encore par la plateforme.')}
                  </p>
                </>
              ) : null}

              {onglet === 'documents' ? (
                d.pieces.length === 0 ? (
                  <Vide
                    titre={t('Aucune pièce')}
                    texte={t('Les pièces d’identité sont effacées à la validation, ou 30 jours après leur dépôt. L’attestation reste au journal (onglet Activité).')}
                  />
                ) : (
                  <>
                    <p className="note-source">
                      {d.verification?.identite_piece
                        ? `${t('Nature déclarée : {piece}.', { piece: libelleNature(t, d.verification.identite_piece) ?? '' })} `
                        : ''}
                      {t('Chaque ouverture d’une pièce est inscrite au journal d’audit.')}
                    </p>
                    <div className="grille">
                      {d.pieces.map((p) => (
                        <Piece key={p.id} piece={p} />
                      ))}
                    </div>
                  </>
                )
              ) : null}

              {onglet === 'activite' ? (
                <section className="carte">
                  <h2>{t('Historique administratif')}</h2>
                  <Chronologie entrees={d.journal} />
                </section>
              ) : null}
            </div>
          </>
        )}
      </Charge>
    </Garde>
  );
}
