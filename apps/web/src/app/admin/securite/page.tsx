'use client';
import Link from 'next/link';
import { useOutils } from '@/components/Langue';
import { useLecture } from '../_lib/rpc';
import { useFiltres } from '../_lib/url';
import { bornes } from '../_lib/periode';
import { libelleAction, libelleResultat, nombre } from '../_lib/libelles';
import { Charge, Garde } from '../_composants/Etats';
import { ChoixPeriode } from '../_composants/ChoixPeriode';
import { StatutCompte } from '../_composants/Elements';

type Securite = {
  evenements: Record<string, number>;
  recuperations_repetees: { email: string; nombre: number }[];
  adresses_multi_comptes: { ip: string; comptes: number }[];
  comptes_sanctionnes: { id: string; nom: string | null; statut: string; depuis: string | null; motif: string | null }[];
  journal_sensible: { id: number; le: string; action: string; acteur: string | null; ressource: string; ressource_id: string | null; resultat: string; raison: string | null }[];
  sessions_actives: number;
  comptes_equipe: number;
};

export default function Securite() {
  const o = useOutils();
  const { t } = o;
  const { valeurs, changer } = useFiltres(['periode', 'du', 'au'] as const);
  const b = bornes(valeurs.periode || '7j', valeurs.du, valeurs.au);
  const lecture = useLecture<Securite>('admin_securite', b);
  const evts: [string, string][] = [
    ['login', t('Connexions réussies')],
    ['logout', t('Déconnexions')],
    ['user_signedup', t('Inscriptions')],
    ['user_recovery_requested', t('Demandes de réinitialisation')],
    ['user_updated_password', t('Mots de passe changés')],
    ['token_revoked', t('Jetons révoqués')],
    ['user_deleted', t('Comptes supprimés')],
  ];
  return (
    <Garde permission="security.read">
      <div className="entete-page">
        <div className="pile">
          <h1>{t('Sécurité')}</h1>
          <p className="secondaire">{t('Événements d’authentification, comptes sanctionnés, changements sensibles et alertes.')}</p>
        </div>
      </div>
      <ChoixPeriode periode={valeurs.periode || '7j'} du={b.du} au={b.au} personnalisee={!!valeurs.du} changer={changer} />
      <Charge {...lecture}>
        {(d) => (
          <>
            <section className="pile">
              <h2>{t('Alertes')}</h2>
              {d.recuperations_repetees.length === 0 && d.adresses_multi_comptes.length === 0 ? (
                <p className="secondaire">{t('Aucune activité inhabituelle détectée sur les dernières 24 heures.')}</p>
              ) : (
                <div className="actions-requises">
                  {d.recuperations_repetees.map((r) => (
                    <div key={r.email} className="action-requise haute">
                      <span className="nombre">{r.nombre}</span>
                      <span>{t('demandes de réinitialisation en 24 h pour {email}', { email: r.email })}</span>
                    </div>
                  ))}
                  {d.adresses_multi_comptes.map((a) => (
                    <div key={a.ip} className="action-requise haute">
                      <span className="nombre">{a.comptes}</span>
                      <span>{t('comptes différents connectés depuis l’adresse {ip} en 24 h', { ip: a.ip })}</span>
                    </div>
                  ))}
                </div>
              )}
              <p className="note-source">
                {t('Règles : 5 réinitialisations ou plus pour une même adresse e-mail, ou 5 comptes ou plus connectés depuis une même adresse IP, en 24 heures. Les tentatives de connexion échouées ne sont pas journalisées par Supabase Auth et ne peuvent pas être affichées.')}
              </p>
            </section>

            <section className="pile">
              <h2>{t('Événements d’authentification')}</h2>
              <div className="indicateurs">
                {evts.map(([cle, nom]) => (
                  <div key={cle} className="indicateur">
                    <span className="valeur">{nombre(o, d.evenements[cle] ?? 0)}</span>
                    <span className="nom">{nom}</span>
                  </div>
                ))}
                <div className="indicateur">
                  <span className="valeur">{nombre(o, d.sessions_actives)}</span>
                  <span className="nom">{t('Sessions ouvertes')}</span>
                  <span className="definition">{t('Maintenant, tous comptes confondus')}</span>
                </div>
                <div className="indicateur">
                  <span className="valeur">{nombre(o, d.comptes_equipe)}</span>
                  <span className="nom">{t('Membres de l’équipe')}</span>
                </div>
              </div>
              <p className="note-source">{t('Source : journal de Supabase Auth, sur la période choisie.')}</p>
            </section>

            <section className="pile">
              <h2>{t('Comptes suspendus ou bloqués')}</h2>
              {d.comptes_sanctionnes.length === 0 ? (
                <p className="secondaire">{t('Aucun.')}</p>
              ) : (
                <div className="tableau-conteneur">
                  <table className="tableau">
                    <thead>
                      <tr>
                        <th scope="col">{t('Compte')}</th>
                        <th scope="col">{t('Statut')}</th>
                        <th scope="col">{t('Depuis')}</th>
                        <th scope="col">{t('Raison')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {d.comptes_sanctionnes.map((c) => (
                        <tr key={c.id}>
                          <td className="principal" data-label={t('Compte')}>
                            <Link className="lien-ligne" href={`/admin/utilisateurs/${c.id}`}>
                              {c.nom ?? t('Sans nom')}
                            </Link>
                          </td>
                          <td data-label={t('Statut')}>
                            <StatutCompte statut={c.statut} />
                          </td>
                          <td data-label={t('Depuis')}>{c.depuis ? o.dateHeure(c.depuis) : '—'}</td>
                          <td data-label={t('Raison')}>{c.motif ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="pile">
              <h2>{t('Changements sensibles et refus')}</h2>
              <p className="note-source">{t('Équipe et permissions, sanctions, révocations de sessions, paramètres, et toute action refusée ou en échec.')}</p>
              {d.journal_sensible.length === 0 ? (
                <p className="secondaire">{t('Aucun sur la période.')}</p>
              ) : (
                <ul className="chronologie">
                  {d.journal_sensible.map((j) => (
                    <li key={j.id}>
                      <strong>{libelleAction(o, j.action)}</strong>
                      <span className="tertiaire">
                        {o.dateHeure(j.le)} · {j.acteur ?? t('Système')}
                        {j.resultat !== 'succes' ? ` · ${libelleResultat(o, j.resultat)}` : ''}
                      </span>
                      {j.raison ? <span className="secondaire petit">« {j.raison} »</span> : null}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </Charge>
    </Garde>
  );
}
