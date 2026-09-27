'use client';
import { useState } from 'react';
import Link from 'next/link';
import { demandeDonnees, TYPES_DEMANDE_DONNEES } from '@presta/schemas';
import { useOutils } from '@/components/Langue';
import { appeler, useLecture, type Page } from '../_lib/rpc';
import { useFiltres, ouNull } from '../_lib/url';
import { usePeut } from '../_lib/contexte';
import { Charge, Garde, Vide } from '../_composants/Etats';
import { Pagination } from '../_composants/Pagination';
import { Confirmation } from '../_composants/Confirmation';
import { messageErreur } from '../_composants/Elements';

type Demande = {
  id: string; created_at: string; profil_id: string | null; profil_nom: string | null; email: string | null; type: string; origine: string;
  statut: string; echeance: string; details: string | null; reponse: string | null; cree_par_nom: string | null; traite_par_nom: string | null; traite_le: string | null;
};
const TYPES = TYPES_DEMANDE_DONNEES;

/**
 * Demandes relatives aux données personnelles : suivi technique et
 * traçabilité. Cette page ne dit pas si la plateforme est « conforme » :
 * elle permet de traiter chaque demande dans les délais et d'en garder trace.
 */
export default function Donnees() {
  const o = useOutils();
  const { t } = o;
  const peut = usePeut();
  const { valeurs, page, changer } = useFiltres(['statut', 'type'] as const);
  const statut = valeurs.statut || 'actives';
  const lecture = useLecture<Page<Demande>>('admin_demandes_donnees', {
    filtre_statut: statut === 'toutes' ? null : statut,
    filtre_type: ouNull(valeurs.type),
    page,
    taille: 25,
  });
  const [nouvelle, setNouvelle] = useState({ email: '', type: 'acces', details: '' });
  const [creer, setCreer] = useState(false);
  const [erreurNouvelle, setErreurNouvelle] = useState<string | null>(null);
  const [action, setAction] = useState<{ d: Demande; statut: 'en_cours' | 'traitee' | 'refusee' } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const libType = (ty: string) =>
    ({ acces: t('Accès'), export: t('Portabilité (export)'), rectification: t('Rectification'), suppression: t('Suppression'), opposition: t('Opposition'), autre: t('Autre') })[ty] ?? ty;
  const libStatut = (s: string) => ({ recue: t('Reçue'), en_cours: t('En cours'), traitee: t('Traitée'), refusee: t('Refusée') })[s] ?? s;
  const libOrigine = (s: string) => ({ email: t('E-mail'), application: t('Application'), automatique: t('Automatique') })[s] ?? s;

  async function exporter(d: Demande) {
    setMessage(null);
    const { data, error } = await appeler<unknown>('admin_exporter_donnees', { demande: d.id });
    if (error) return setMessage(messageErreur(o, error));
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const lien = document.createElement('a');
    lien.href = url;
    lien.download = `donnees-${d.id.slice(0, 8)}.json`;
    lien.click();
    // Révoquée après coup : certains navigateurs annulent un téléchargement révoqué trop tôt.
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    setMessage(t('Export téléchargé et inscrit au journal. Transmettez-le à la personne par un canal sûr.'));
  }

  return (
    <Garde permission="privacy.read">
      <div className="entete-page">
        <div className="pile">
          <h1>{t('Données personnelles')}</h1>
          <p className="secondaire">{t('Demandes d’accès, d’export, de rectification ou de suppression : suivi, échéances et traçabilité.')}</p>
        </div>
      </div>
      <p className="bandeau-info">
        {t('Cette page aide à traiter les demandes et à en garder la trace ; elle ne garantit pas à elle seule la conformité juridique de la plateforme. Les suppressions faites par les utilisateurs eux-mêmes sont consignées automatiquement.')}
      </p>

      {peut('privacy.manage') ? (
        <section className="carte">
          <h2>{t('Consigner une demande reçue')}</h2>
          <form
            className="filtres"
            onSubmit={(e) => {
              e.preventDefault();
              const saisie = demandeDonnees.safeParse({ email: nouvelle.email, type: nouvelle.type, details: nouvelle.details || undefined });
              if (!saisie.success) return setErreurNouvelle(t(saisie.error.issues[0].message));
              setErreurNouvelle(null);
              setCreer(true);
            }}
          >
            <label className="champ large">
              {t('E-mail de la personne')}
              <input className="saisie" type="email" required value={nouvelle.email} onChange={(e) => setNouvelle({ ...nouvelle, email: e.target.value })} />
            </label>
            <label className="champ">
              {t('Type')}
              <select className="saisie" value={nouvelle.type} onChange={(e) => setNouvelle({ ...nouvelle, type: e.target.value })}>
                {TYPES.map((ty) => (
                  <option key={ty} value={ty}>
                    {libType(ty)}
                  </option>
                ))}
              </select>
            </label>
            <label className="champ large">
              {t('Précisions')}
              <input className="saisie" value={nouvelle.details} onChange={(e) => setNouvelle({ ...nouvelle, details: e.target.value })} />
            </label>
            <button className="bouton plein">{t('Consigner')}</button>
          </form>
          {erreurNouvelle ? (
            <p className="erreur" role="alert">
              {erreurNouvelle}
            </p>
          ) : null}
        </section>
      ) : null}

      <div className="filtres">
        <label className="champ">
          {t('Statut')}
          <select className="saisie" value={statut} onChange={(e) => changer({ statut: e.target.value === 'actives' ? null : e.target.value })}>
            <option value="actives">{t('À traiter')}</option>
            {['recue', 'en_cours', 'traitee', 'refusee'].map((s) => (
              <option key={s} value={s}>
                {libStatut(s)}
              </option>
            ))}
            <option value="toutes">{t('Toutes')}</option>
          </select>
        </label>
        <label className="champ">
          {t('Type')}
          <select className="saisie" value={valeurs.type} onChange={(e) => changer({ type: e.target.value })}>
            <option value="">{t('Tous')}</option>
            {TYPES.map((ty) => (
              <option key={ty} value={ty}>
                {libType(ty)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {message ? (
        <p className="bandeau-info" role="status">
          {message}
        </p>
      ) : null}
      <Charge {...lecture}>
        {(d) =>
          d.lignes.length === 0 ? (
            <Vide titre={t('Aucune demande')} texte={statut === 'actives' ? t('Aucune demande en attente.') : t('Aucune demande ne correspond à ces critères.')} />
          ) : (
            <>
              <div className="tableau-conteneur">
                <table className="tableau">
                  <thead>
                    <tr>
                      <th scope="col">{t('Demande')}</th>
                      <th scope="col">{t('Personne')}</th>
                      <th scope="col">{t('Statut')}</th>
                      <th scope="col">{t('Échéance')}</th>
                      <th scope="col">{t('Traitement')}</th>
                      <th scope="col">
                        <span className="visuellement-cache">{t('Actions')}</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.lignes.map((x) => {
                      const enRetard = (x.statut === 'recue' || x.statut === 'en_cours') && x.echeance < new Date().toISOString().slice(0, 10);
                      return (
                        <tr key={x.id}>
                          <td className="principal" data-label={t('Demande')}>
                            <strong>{libType(x.type)}</strong>
                            <div className="tertiaire">
                              {libOrigine(x.origine)} · {o.dateHeure(x.created_at)}
                            </div>
                            {x.details ? <div className="secondaire petit">{x.details}</div> : null}
                          </td>
                          <td data-label={t('Personne')}>
                            {x.profil_id && peut('users.read') ? (
                              <Link className="lien" href={`/admin/utilisateurs/${x.profil_id}`}>
                                {x.profil_nom ?? x.email}
                              </Link>
                            ) : (
                              x.email ?? t('Compte supprimé')
                            )}
                            {x.email && !x.profil_id ? <div className="tertiaire">{t('Aucun compte trouvé')}</div> : null}
                          </td>
                          <td data-label={t('Statut')}>{libStatut(x.statut)}</td>
                          <td data-label={t('Échéance')}>
                            <span className={enRetard ? 'erreur' : undefined}>{o.dateCourte(x.echeance)}</span>
                          </td>
                          <td data-label={t('Traitement')}>
                            {x.traite_par_nom ? `${x.traite_par_nom}${x.traite_le ? ` · ${o.dateHeure(x.traite_le)}` : ''}` : '—'}
                            {x.reponse ? <div className="tertiaire">« {x.reponse} »</div> : null}
                          </td>
                          <td data-label={t('Actions')}>
                            {peut('privacy.manage') && (x.statut === 'recue' || x.statut === 'en_cours') ? (
                              <span className="ligne">
                                {x.statut === 'recue' ? (
                                  <button className="bouton vide petit" onClick={() => setAction({ d: x, statut: 'en_cours' })}>
                                    {t('Prendre en charge')}
                                  </button>
                                ) : null}
                                {x.statut === 'en_cours' && (x.type === 'acces' || x.type === 'export') && x.profil_id ? (
                                  <button className="bouton vide petit" onClick={() => exporter(x)}>
                                    {t('Exporter ses données')}
                                  </button>
                                ) : null}
                                <button className="bouton plein petit" onClick={() => setAction({ d: x, statut: 'traitee' })}>
                                  {t('Marquer traitée')}
                                </button>
                                <button className="bouton discret" onClick={() => setAction({ d: x, statut: 'refusee' })}>
                                  {t('Refuser')}
                                </button>
                              </span>
                            ) : null}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <Pagination page={d.page} taille={d.taille} total={d.total} aller={(p) => changer({ page: p })} />
            </>
          )
        }
      </Charge>

      <section className="carte">
        <h2>{t('Cookies et consentement')}</h2>
        <p className="secondaire">
          {t('La plateforme ne dépose que deux cookies : la session (indispensable, HttpOnly) et la langue choisie (préférence). Aucun cookie de mesure d’audience ni publicitaire, aucun traceur tiers : aucun consentement n’est à recueillir, donc aucun registre de consentement à superviser. Détail : docs/securite/COOKIE_AUDIT.md.')}
        </p>
      </section>

      <Confirmation
        ouverte={creer}
        titre={t('Consigner cette demande ?')}
        texte={t('Elle reçoit une échéance selon le paramètre « Échéance interne de traitement ».')}
        libelleConfirmer={t('Consigner')}
        fermer={() => setCreer(false)}
        executer={async () => {
          const saisie = demandeDonnees.safeParse({ email: nouvelle.email, type: nouvelle.type, details: nouvelle.details || undefined });
          if (!saisie.success) return t(saisie.error.issues[0].message);
          const { error } = await appeler('admin_creer_demande_donnees', { ...saisie.data, details: saisie.data.details || null });
          if (error) return error.hint === 'adresse_invalide' ? t('Adresse e-mail invalide') : messageErreur(o, error);
          setNouvelle({ email: '', type: 'acces', details: '' });
          lecture.recharger();
          return null;
        }}
      />
      {action ? (
        <Confirmation
          ouverte
          titre={action.statut === 'en_cours' ? t('Prendre en charge cette demande ?') : action.statut === 'traitee' ? t('Marquer cette demande comme traitée ?') : t('Refuser cette demande ?')}
          texte={action.statut === 'en_cours' ? t('Elle passe « En cours ».') : t('Indiquez la réponse apportée à la personne ; elle est conservée au journal.')}
          libelleConfirmer={t('Confirmer')}
          raison={action.statut === 'en_cours' ? undefined : 'obligatoire'}
          fermer={() => setAction(null)}
          executer={async (raison) => {
            const { error } = await appeler('admin_traiter_demande_donnees', { demande: action.d.id, statut: action.statut, reponse: raison || null });
            if (error) return messageErreur(o, error);
            lecture.recharger();
            return null;
          }}
        />
      ) : null}
    </Garde>
  );
}
