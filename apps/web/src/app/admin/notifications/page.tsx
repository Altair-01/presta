'use client';
import Link from 'next/link';
import { useOutils } from '@/components/Langue';
import { useLecture, type Page } from '../_lib/rpc';
import { useFiltres, ouNull } from '../_lib/url';
import { usePeut } from '../_lib/contexte';
import { libelleEnvoi, libelleOrigine, libelleTypeNotification, nombre } from '../_lib/libelles';
import { Charge, Garde, Vide } from '../_composants/Etats';
import { Onglets } from '../_composants/Onglets';
import { Pagination } from '../_composants/Pagination';

type Notification = {
  id: string; type: string; titre: string; corps: string; created_at: string; lue_le: string | null; reservation_id: string | null;
  destinataire_id: string; destinataire_nom: string | null;
};
type Envoi = {
  id: number; created_at: string; origine: string; titre: string | null; nb_appareils: number; statut: string; code_http: number | null;
  tickets_ok: number | null; tickets_erreur: number | null; erreur: string | null; verifie_le: string | null;
  destinataire_id: string | null; destinataire_nom: string | null;
};
const TYPES = ['nouvelle_demande', 'reservation_confirmee', 'reservation_refusee', 'demande_sans_reponse', 'prestation_terminee', 'reservation_annulee'];

function Notifications() {
  const o = useOutils();
  const { t } = o;
  const peut = usePeut();
  const { valeurs, page, changer } = useFiltres(['type', 'lue', 'du', 'au'] as const);
  const lecture = useLecture<Page<Notification>>('admin_notifications', {
    filtre_type: ouNull(valeurs.type),
    lue: ouNull(valeurs.lue),
    du: ouNull(valeurs.du),
    au: ouNull(valeurs.au),
    page,
    taille: 25,
  });
  return (
    <>
      <div className="filtres">
        <label className="champ">
          {t('Type')}
          <select className="saisie" value={valeurs.type} onChange={(e) => changer({ type: e.target.value })}>
            <option value="">{t('Tous')}</option>
            {TYPES.map((ty) => (
              <option key={ty} value={ty}>
                {libelleTypeNotification(o, ty)}
              </option>
            ))}
          </select>
        </label>
        <label className="champ">
          {t('Lecture')}
          <select className="saisie" value={valeurs.lue} onChange={(e) => changer({ lue: e.target.value })}>
            <option value="">{t('Toutes')}</option>
            <option value="oui">{t('Lues')}</option>
            <option value="non">{t('Non lues')}</option>
          </select>
        </label>
        <label className="champ">
          {t('Du')}
          <input className="saisie" type="date" value={valeurs.du} onChange={(e) => changer({ du: e.target.value })} />
        </label>
        <label className="champ">
          {t('Au')}
          <input className="saisie" type="date" value={valeurs.au} onChange={(e) => changer({ au: e.target.value })} />
        </label>
      </div>
      <Charge {...lecture}>
        {(d) =>
          d.lignes.length === 0 ? (
            <Vide titre={t('Aucune notification')} />
          ) : (
            <>
              <div className="tableau-conteneur">
                <table className="tableau">
                  <thead>
                    <tr>
                      <th scope="col">{t('Notification')}</th>
                      <th scope="col">{t('Destinataire')}</th>
                      <th scope="col">{t('Date')}</th>
                      <th scope="col">{t('Lecture')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.lignes.map((n) => (
                      <tr key={n.id}>
                        <td className="principal" data-label={t('Notification')}>
                          <strong>{libelleTypeNotification(o, n.type)}</strong>
                          <div className="tertiaire">{n.titre}</div>
                          {n.reservation_id && peut('bookings.read') ? (
                            <Link className="lien petit" href={`/admin/reservations/${n.reservation_id}`}>
                              {t('Réservation #{n}', { n: n.reservation_id.slice(0, 8) })}
                            </Link>
                          ) : null}
                        </td>
                        <td data-label={t('Destinataire')}>
                          {peut('users.read') ? (
                            <Link className="lien" href={`/admin/utilisateurs/${n.destinataire_id}`}>
                              {n.destinataire_nom ?? t('Sans nom')}
                            </Link>
                          ) : (
                            n.destinataire_nom
                          )}
                        </td>
                        <td data-label={t('Date')}>{o.dateHeure(n.created_at)}</td>
                        <td data-label={t('Lecture')}>{n.lue_le ? t('Lue le {date}', { date: o.dateHeure(n.lue_le) }) : <span className="tertiaire">{t('Non lue')}</span>}</td>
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
    </>
  );
}

function EnvoisPush() {
  const o = useOutils();
  const { t } = o;
  const { valeurs, page, changer } = useFiltres(['statut', 'origine'] as const);
  const lecture = useLecture<Page<Envoi> & { resume: Record<string, number> | null }>('admin_envois_push', {
    filtre_statut: ouNull(valeurs.statut),
    origine: ouNull(valeurs.origine),
    page,
    taille: 25,
  });
  return (
    <>
      <p className="note-source">
        {t('Chaque envoi vers le service de notifications d’Expo est noté ; sa réponse est relevée toutes les 5 minutes (acceptée, partielle, en erreur). Le contenu des messages n’est jamais conservé ici. Les e-mails d’authentification sont envoyés par Supabase et ne sont pas suivis.')}
      </p>
      <div className="filtres">
        <label className="champ">
          {t('Statut')}
          <select className="saisie" value={valeurs.statut} onChange={(e) => changer({ statut: e.target.value })}>
            <option value="">{t('Tous')}</option>
            {['envoye', 'accepte', 'partiel', 'erreur', 'inconnu'].map((s) => (
              <option key={s} value={s}>
                {libelleEnvoi(o, s)}
              </option>
            ))}
          </select>
        </label>
        <label className="champ">
          {t('Origine')}
          <select className="saisie" value={valeurs.origine} onChange={(e) => changer({ origine: e.target.value })}>
            <option value="">{t('Toutes')}</option>
            {['notification', 'message', 'systeme'].map((s) => (
              <option key={s} value={s}>
                {libelleOrigine(o, s)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <Charge {...lecture}>
        {(d) => (
          <>
            {d.resume ? (
              <div className="indicateurs">
                {Object.entries(d.resume).map(([s, n]) => (
                  <div key={s} className="indicateur">
                    <span className="valeur">{nombre(o, n)}</span>
                    <span className="nom">{libelleEnvoi(o, s)}</span>
                    <span className="definition">{t('7 derniers jours')}</span>
                  </div>
                ))}
              </div>
            ) : null}
            {d.lignes.length === 0 ? (
              <Vide titre={t('Aucun envoi')} texte={t('Les envois apparaîtront ici dès la prochaine notification push.')} />
            ) : (
              <>
                <div className="tableau-conteneur">
                  <table className="tableau">
                    <thead>
                      <tr>
                        <th scope="col">{t('Envoi')}</th>
                        <th scope="col">{t('Destinataire')}</th>
                        <th scope="col" className="nombre">{t('Appareils')}</th>
                        <th scope="col">{t('Statut')}</th>
                        <th scope="col">{t('Date')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {d.lignes.map((e) => (
                        <tr key={e.id}>
                          <td className="principal" data-label={t('Envoi')}>
                            <strong>{libelleOrigine(o, e.origine)}</strong>
                            {e.titre ? <div className="tertiaire">{e.titre}</div> : null}
                          </td>
                          <td data-label={t('Destinataire')}>{e.destinataire_nom ?? '—'}</td>
                          <td className="nombre" data-label={t('Appareils')}>{e.nb_appareils}</td>
                          <td data-label={t('Statut')}>
                            <span className={`statut envoi-${e.statut}`}>{libelleEnvoi(o, e.statut)}</span>
                            {e.erreur ? <div className="erreur" role="alert">{e.erreur}</div> : null}
                          </td>
                          <td data-label={t('Date')}>{o.dateHeure(e.created_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Pagination page={d.page} taille={d.taille} total={d.total} aller={(p) => changer({ page: p })} />
              </>
            )}
          </>
        )}
      </Charge>
    </>
  );
}

export default function NotificationsAdmin() {
  const { t } = useOutils();
  const { valeurs, changer } = useFiltres(['onglet'] as const);
  const onglet = valeurs.onglet || 'notifications';
  return (
    <Garde permission="notifications.read">
      <div className="entete-page">
        <div className="pile">
          <h1>{t('Notifications')}</h1>
          <p className="secondaire">{t('Notifications envoyées dans l’application, et suivi des notifications push.')}</p>
        </div>
      </div>
      <Onglets
        actif={onglet}
        choisir={(cle) => changer({ onglet: cle === 'notifications' ? null : cle })}
        onglets={[
          { cle: 'notifications', libelle: t('Dans l’application') },
          { cle: 'push', libelle: t('Envois push') },
        ]}
      />
      {onglet === 'push' ? <EnvoisPush /> : <Notifications />}
    </Garde>
  );
}
