'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { categorieCatalogue } from '@presta/schemas';
import type { Prestation } from '@presta/types';
import { useOutils } from '@/components/Langue';
import { dureeAffichee, prixAffiche } from '@/lib/outils';
import { appeler, useLecture, type Page } from '../_lib/rpc';
import { useFiltres, useSaisieDifferee, ouNull } from '../_lib/url';
import { usePeut } from '../_lib/contexte';
import { useFamilles } from '../_lib/catalogue';
import { nombre } from '../_lib/libelles';
import { Charge, Garde, Vide } from '../_composants/Etats';
import { Onglets } from '../_composants/Onglets';
import { Pagination } from '../_composants/Pagination';
import { Confirmation } from '../_composants/Confirmation';
import { messageErreur } from '../_composants/Elements';

type Metier = {
  id: string; key: string; label: string; hint: string | null; ordre: number; actif: boolean; questions: number; forme: string | null;
  prestataires: number; verifies: number; prestations: number; reservations_90j: number;
};
type Famille = { id: string; key: string; label: string; hint: string | null; ordre: number; actif: boolean; metiers: Metier[] };
type LignePrestation = Pick<Prestation, 'id' | 'titre' | 'mecanique' | 'forme' | 'regle_prix' | 'prix_fcfa' | 'prix_max_fcfa' | 'unite' | 'duree_minutes' | 'actif'> & {
  prestataire_id: string; prestataire_nom: string; verifie: boolean; metier: string; famille: string; reservations: number;
};
type Edition = { id: string | null; parent: string | null; label: string; hint: string; ordre: string };

/** Création ou modification d'une famille ou d'un métier. */
function Editeur({ edition, familles, fermer, apres }: { edition: Edition; familles: Famille[]; fermer: () => void; apres: () => void }) {
  const o = useOutils();
  const { t } = o;
  const boite = useRef<HTMLDialogElement>(null);
  const [v, setV] = useState(edition);
  const [erreur, setErreur] = useState<string | null>(null);
  // Un double clic sur « Enregistrer » ne doit pas créer deux familles ou deux métiers.
  const [envoi, setEnvoi] = useState(false);
  useEffect(() => {
    boite.current?.showModal();
  }, []);
  const estMetier = edition.parent !== null;
  async function enregistrer(e: React.FormEvent) {
    e.preventDefault();
    if (envoi) return;
    const saisie = categorieCatalogue.safeParse({ label: v.label, hint: v.hint || undefined, ordre: v.ordre.trim() ? Number(v.ordre) : undefined });
    if (!saisie.success) return setErreur(t(saisie.error.issues[0].message));
    setEnvoi(true);
    const { error } = await appeler('admin_enregistrer_categorie', {
      categorie: v.id,
      parent: estMetier ? v.parent : null,
      label: saisie.data.label,
      hint: saisie.data.hint ?? null,
      ordre: saisie.data.ordre ?? null,
    });
    setEnvoi(false);
    if (error) {
      const connus: Record<string, string> = { libelle_requis: t('Indiquez un libellé.'), niveau_invalide: t('Deux niveaux seulement : famille, puis métier.') };
      return setErreur(connus[error.hint ?? ''] ?? messageErreur(o, error));
    }
    apres();
    fermer();
  }
  return (
    <dialog ref={boite} className="dialogue" onClose={fermer} aria-labelledby="editeur-titre">
      <form className="pile" onSubmit={enregistrer}>
        <h2 id="editeur-titre">
          {edition.id ? (estMetier ? t('Modifier le métier') : t('Modifier la famille')) : estMetier ? t('Nouveau métier') : t('Nouvelle famille')}
        </h2>
        <label className="champ">
          {t('Libellé')}
          <input className="saisie" value={v.label} maxLength={80} onChange={(e) => setV({ ...v, label: e.target.value })} />
        </label>
        <p className="note-source">
          {t('Le libellé sert aussi de clé de traduction : un libellé nouveau ou modifié s’affiche en français dans l’application anglaise tant que sa traduction n’est pas ajoutée.')}
        </p>
        <label className="champ">
          {t('Description courte (facultatif)')}
          <input className="saisie" value={v.hint} maxLength={160} onChange={(e) => setV({ ...v, hint: e.target.value })} />
        </label>
        {estMetier ? (
          <label className="champ">
            {t('Famille')}
            <select className="saisie" value={v.parent ?? ''} onChange={(e) => setV({ ...v, parent: e.target.value })}>
              {familles.map((f) => (
                <option key={f.id} value={f.id}>
                  {o.catalogue(f.label)}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        <label className="champ">
          {t('Ordre d’affichage')}
          <input className="saisie" type="number" value={v.ordre} onChange={(e) => setV({ ...v, ordre: e.target.value })} />
        </label>
        {erreur ? (
          <p className="erreur" role="alert">
            {erreur}
          </p>
        ) : null}
        <div className="ligne fin">
          <button type="button" className="bouton vide" onClick={fermer} disabled={envoi}>
            {t('Annuler')}
          </button>
          <button className="bouton plein" disabled={envoi} aria-busy={envoi}>
            {t('Enregistrer')}
          </button>
        </div>
      </form>
    </dialog>
  );
}

function Prestations() {
  const o = useOutils();
  const { t } = o;
  const peut = usePeut();
  const familles = useFamilles();
  const { valeurs, page, changer } = useFiltres(['q', 'famille', 'actif', 'mecanique'] as const);
  const [saisie, setSaisie] = useSaisieDifferee(valeurs.q, (q) => changer({ q }));
  const lecture = useLecture<Page<LignePrestation>>('admin_prestations', {
    recherche: ouNull(valeurs.q),
    famille: ouNull(valeurs.famille),
    filtre_actif: valeurs.actif === '' ? null : valeurs.actif === 'oui',
    mecanique: ouNull(valeurs.mecanique),
    page,
    taille: 25,
  });
  const [cible, setCible] = useState<LignePrestation | null>(null);
  const mecanique = (m: string) => ({ instantanee: t('Réservation directe'), demande: t('Sur demande'), devis: t('Sur devis') })[m] ?? m;
  return (
    <>
      <div className="filtres" role="search">
        <label className="champ large">
          {t('Rechercher')}
          <input className="saisie" type="search" value={saisie} onChange={(e) => setSaisie(e.target.value)} placeholder={t('Prestation ou prestataire')} />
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
          {t('État')}
          <select className="saisie" value={valeurs.actif} onChange={(e) => changer({ actif: e.target.value })}>
            <option value="">{t('Toutes')}</option>
            <option value="oui">{t('Actives')}</option>
            <option value="non">{t('Désactivées')}</option>
          </select>
        </label>
        <label className="champ">
          {t('Fonctionnement')}
          <select className="saisie" value={valeurs.mecanique} onChange={(e) => changer({ mecanique: e.target.value })}>
            <option value="">{t('Tous')}</option>
            {['instantanee', 'demande', 'devis'].map((m) => (
              <option key={m} value={m}>
                {mecanique(m)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <Charge {...lecture}>
        {(d) =>
          d.lignes.length === 0 ? (
            <Vide titre={t('Aucune prestation')} />
          ) : (
            <>
              <div className="tableau-conteneur">
                <table className="tableau">
                  <thead>
                    <tr>
                      <th scope="col">{t('Prestation')}</th>
                      <th scope="col">{t('Prestataire')}</th>
                      <th scope="col">{t('Prix')}</th>
                      <th scope="col">{t('Durée')}</th>
                      <th scope="col" className="nombre">{t('Réservations')}</th>
                      <th scope="col">{t('État')}</th>
                      <th scope="col">
                        <span className="visuellement-cache">{t('Actions')}</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.lignes.map((p) => (
                      <tr key={p.id}>
                        <td className="principal" data-label={t('Prestation')}>
                          <strong>{p.titre}</strong>
                          <div className="tertiaire">
                            {mecanique(p.mecanique)} · {o.catalogue(p.metier)}
                          </div>
                        </td>
                        <td data-label={t('Prestataire')}>
                          <Link className="lien" href={`/admin/prestataires/${p.prestataire_id}`}>
                            {p.prestataire_nom}
                          </Link>
                        </td>
                        <td data-label={t('Prix')}>{prixAffiche(o, p)}</td>
                        <td data-label={t('Durée')}>{dureeAffichee(o, p.duree_minutes) ?? '—'}</td>
                        <td className="nombre" data-label={t('Réservations')}>{nombre(o, p.reservations)}</td>
                        <td data-label={t('État')}>{p.actif ? <span className="statut actif">{t('Active')}</span> : <span className="statut annulee">{t('Désactivée')}</span>}</td>
                        <td data-label={t('Actions')}>
                          {peut('catalog.write') ? (
                            <button className={`bouton ${p.actif ? 'danger' : 'vide'} petit`} onClick={() => setCible(p)}>
                              {p.actif ? t('Désactiver') : t('Réactiver')}
                            </button>
                          ) : null}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination page={d.page} taille={d.taille} total={d.total} aller={(n) => changer({ page: n })} />
            </>
          )
        }
      </Charge>
      {cible ? (
        <Confirmation
          ouverte
          titre={cible.actif ? t('Désactiver cette prestation ?') : t('Réactiver cette prestation ?')}
          texte={
            cible.actif
              ? t('Elle disparaît de la fiche et ne peut plus être demandée. Le prestataire est prévenu. Les réservations existantes ne changent pas.')
              : t('Elle réapparaît sur la fiche du prestataire.')
          }
          libelleConfirmer={cible.actif ? t('Désactiver') : t('Réactiver')}
          danger={cible.actif}
          raison="obligatoire"
          fermer={() => setCible(null)}
          executer={async (raison) => {
            const { error } = await appeler('admin_activer_prestation', { prestation: cible.id, actif: !cible.actif, raison });
            if (error) return messageErreur(o, error);
            lecture.recharger();
            return null;
          }}
        />
      ) : null}
    </>
  );
}

export default function Catalogue() {
  const o = useOutils();
  const { t } = o;
  const peut = usePeut();
  const { valeurs, changer } = useFiltres(['onglet'] as const);
  const onglet = valeurs.onglet || 'metiers';
  const lecture = useLecture<Famille[]>('admin_catalogue', {});
  const [edition, setEdition] = useState<Edition | null>(null);
  const [bascule, setBascule] = useState<{ id: string; label: string; actif: boolean; impact: number } | null>(null);
  const ecrire = peut('catalog.write');

  return (
    <Garde permission="catalog.read">
      <div className="entete-page">
        <div className="pile">
          <h1>{t('Catalogue')}</h1>
          <p className="secondaire">{t('Familles et métiers de la plateforme (deux niveaux), et prestations proposées par les prestataires.')}</p>
        </div>
      </div>
      <Onglets
        actif={onglet}
        choisir={(cle) => changer({ onglet: cle === 'metiers' ? null : cle })}
        onglets={[
          { cle: 'metiers', libelle: t('Familles et métiers') },
          { cle: 'prestations', libelle: t('Prestations') },
        ]}
      />
      {onglet === 'prestations' ? (
        <Prestations />
      ) : (
        <Charge {...lecture}>
          {(familles) => (
            <>
              {ecrire ? (
                <div className="ligne">
                  <button className="bouton vide petit" onClick={() => setEdition({ id: null, parent: null, label: '', hint: '', ordre: '' })}>
                    {t('Nouvelle famille')}
                  </button>
                </div>
              ) : null}
              <p className="note-source">
                {t('Désactiver un métier ou une famille le retire des applications et de la recherche, y compris pour les versions déjà installées. Les fiches concernées ne sont plus trouvables tant qu’il reste désactivé.')}
              </p>
              {familles.map((f) => (
                <section key={f.id} className="carte">
                  <div className="ligne entre">
                    <div className="pile" style={{ gap: 2 }}>
                      <h2>
                        {o.catalogue(f.label)} {!f.actif ? <span className="statut annulee">{t('Désactivée')}</span> : null}
                      </h2>
                      {f.hint ? <span className="tertiaire">{f.hint}</span> : null}
                    </div>
                    {ecrire ? (
                      <span className="ligne">
                        <button className="bouton discret" onClick={() => setEdition({ id: f.id, parent: null, label: f.label, hint: f.hint ?? '', ordre: String(f.ordre) })}>
                          {t('Modifier')}
                        </button>
                        <button className="bouton discret" onClick={() => setEdition({ id: null, parent: f.id, label: '', hint: '', ordre: '' })}>
                          {t('Ajouter un métier')}
                        </button>
                        <button
                          className="bouton discret"
                          onClick={() => setBascule({ id: f.id, label: f.label, actif: f.actif, impact: f.metiers.reduce((n, m) => n + m.verifies, 0) })}
                        >
                          {f.actif ? t('Désactiver') : t('Activer')}
                        </button>
                      </span>
                    ) : null}
                  </div>
                  {f.metiers.length === 0 ? (
                    <p className="secondaire">{t('Aucun métier.')}</p>
                  ) : (
                    <div className="tableau-conteneur">
                      <table className="tableau">
                        <thead>
                          <tr>
                            <th scope="col">{t('Métier')}</th>
                            <th scope="col" className="nombre">{t('Prestataires')}</th>
                            <th scope="col" className="nombre">{t('Prestations actives')}</th>
                            <th scope="col" className="nombre">{t('Réservations (90 j)')}</th>
                            <th scope="col" className="nombre">{t('Questions du formulaire')}</th>
                            <th scope="col">{t('État')}</th>
                            <th scope="col">
                              <span className="visuellement-cache">{t('Actions')}</span>
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {f.metiers.map((m) => (
                            <tr key={m.id}>
                              <td className="principal" data-label={t('Métier')}>
                                <strong>{o.catalogue(m.label)}</strong>
                                {m.hint ? <div className="tertiaire">{m.hint}</div> : null}
                              </td>
                              <td className="nombre" data-label={t('Prestataires')}>
                                <Link className="lien" href={`/admin/prestataires?famille=${m.id}`}>
                                  {t('{v} vérifiés / {n}', { v: m.verifies, n: m.prestataires })}
                                </Link>
                              </td>
                              <td className="nombre" data-label={t('Prestations actives')}>{nombre(o, m.prestations)}</td>
                              <td className="nombre" data-label={t('Réservations (90 j)')}>{nombre(o, m.reservations_90j)}</td>
                              <td className="nombre" data-label={t('Questions du formulaire')}>{nombre(o, m.questions)}</td>
                              <td data-label={t('État')}>{m.actif ? <span className="statut actif">{t('Actif')}</span> : <span className="statut annulee">{t('Désactivé')}</span>}</td>
                              <td data-label={t('Actions')}>
                                {ecrire ? (
                                  <span className="ligne">
                                    <button className="bouton discret" onClick={() => setEdition({ id: m.id, parent: f.id, label: m.label, hint: m.hint ?? '', ordre: String(m.ordre) })}>
                                      {t('Modifier')}
                                    </button>
                                    <button className="bouton discret" onClick={() => setBascule({ id: m.id, label: m.label, actif: m.actif, impact: m.verifies })}>
                                      {m.actif ? t('Désactiver') : t('Activer')}
                                    </button>
                                  </span>
                                ) : null}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              ))}
              {edition ? <Editeur edition={edition} familles={familles} fermer={() => setEdition(null)} apres={lecture.recharger} /> : null}
            </>
          )}
        </Charge>
      )}
      {bascule ? (
        <Confirmation
          ouverte
          titre={bascule.actif ? t('Désactiver « {nom} » ?', { nom: o.catalogue(bascule.label) }) : t('Activer « {nom} » ?', { nom: o.catalogue(bascule.label) })}
          texte={
            bascule.actif
              ? t('{n} prestataire(s) vérifié(s) ne seront plus trouvables tant que cette catégorie reste désactivée.', { n: bascule.impact })
              : t('La catégorie réapparaît dans les applications et la recherche.')
          }
          libelleConfirmer={bascule.actif ? t('Désactiver') : t('Activer')}
          danger={bascule.actif}
          raison={bascule.actif ? 'obligatoire' : 'facultative'}
          fermer={() => setBascule(null)}
          executer={async (raison) => {
            const { error } = await appeler('admin_activer_categorie', { categorie: bascule.id, actif: !bascule.actif, raison });
            if (error) return messageErreur(o, error);
            lecture.recharger();
            return null;
          }}
        />
      ) : null}
    </Garde>
  );
}
