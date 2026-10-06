'use client';
import { useState } from 'react';
import { useOutils } from '@/components/Langue';
import type { Outils } from '@/lib/outils';
import { appeler, useLecture } from '../../_lib/rpc';
import { usePeut } from '../../_lib/contexte';
import { Charge } from '../../_composants/Etats';
import { Confirmation } from '../../_composants/Confirmation';
import { messageErreur } from '../../_composants/Elements';

type Evenement = {
  rang: number; type: string; le: string; role: string; acteur: string | null; methode: string | null;
  session: string | null; ip: string | null; agent: string | null; hash: string; hash_precedent: string | null;
};
type ClotureDetail = {
  etat: {
    etat_prestation: string; etat_cloture: string; declaree_terminee_le: string | null; declaree_par: string | null;
    validation_echeance: string | null; validee_le: string | null; validation_methode: string | null;
    cloturee_le: string | null; raisons: string[];
  };
  historique: Evenement[];
  chaine: { intacte: boolean; evenements: number; rupture_rang?: number };
  dossier: {
    identifiant: string; cloturee_le: string; mode: string; issue: string; montant_final_fcfa: number | null;
    hash_paquet: string; hash_evenement: string;
  } | null;
  verification: { dossier: boolean; intact?: boolean };
};

function libelles(o: Outils) {
  const { t } = o;
  return {
    prestation: { a_venir: t('À venir'), declaree_terminee: t('Déclarée terminée'), contestee: t('Contestée'), validee: t('Confirmée'), annulee: t('Annulée') } as Record<string, string>,
    cloture: {
      ouverte: t('Ouverte'), en_attente: t('En attente'), contestee: t('Contestée'), cloturee: t('Clôturée'),
      cloturee_avec_litige: t('Clôturée avec litige'), cloturee_par_equipe: t('Clôturée par l’équipe'), annulee: t('Annulée'),
    } as Record<string, string>,
    raison: {
      DEJA_CLOTUREE: t('Déjà clôturée'), RESERVATION_ANNULEE: t('Réservation annulée'),
      RESERVATION_NON_CONFIRMEE: t('Réservation non confirmée'), PRESTATION_NON_DECLAREE: t('Prestation pas encore déclarée terminée'),
      VALIDATION_CLIENT_REQUISE: t('Confirmation du client attendue'),
      CONTESTATION_EN_COURS: t('Prestation contestée : décision de l’équipe attendue'), LITIGE_ACTIF: t('Litige en cours'),
    } as Record<string, string>,
    evenement: {
      reprise: t('Reprise de l’existant'), creee: t('Demande créée'), confirmee: t('Confirmée'), refusee: t('Refusée'),
      annulee: t('Annulée'), devis_accepte: t('Devis accepté'), prestation_declaree: t('Prestation déclarée terminée'),
      prestation_validee: t('Prestation confirmée'), prestation_contestee: t('Prestation contestée'),
      litige_ouvert: t('Litige ouvert'), litige_clos: t('Litige clos'), cloturee: t('Réservation clôturée'),
    } as Record<string, string>,
    role: { client: t('Client'), prestataire: t('Prestataire'), equipe: t('Équipe'), systeme: t('Serveur') } as Record<string, string>,
    methode: {
      explicite: t('confirmation du client'), tacite: t('sans réponse à l’échéance'), equipe: t('décision de l’équipe'),
      reprise: t('reprise de l’existant'), prestataire: t('par le prestataire'), systeme: t('constatée par le serveur'),
    } as Record<string, string>,
    mode: { validation: t('confirmation du client'), tacite: t('sans réponse à l’échéance'), equipe: t('décision de l’équipe') } as Record<string, string>,
    issue: { realisee: t('prestation réalisée'), non_realisee: t('prestation non réalisée') } as Record<string, string>,
  };
}

/** Une empreinte se lit par son début ; la valeur entière reste dans l'infobulle. */
function Empreinte({ valeur }: { valeur: string | null }) {
  return valeur ? <code title={valeur}>{valeur.slice(0, 12)}…</code> : <>—</>;
}

/**
 * Clôture d'une réservation, vue de l'équipe : états, ce qui manque, dossier
 * et son empreinte, chaîne de l'historique (adresse IP et navigateur compris,
 * que les parties ne voient pas), et la décision de l'équipe quand la
 * réservation ne se clôture pas seule.
 */
export function ClotureAdmin({ id, statut, apresDecision }: { id: string; statut: string; apresDecision: () => void }) {
  const o = useOutils();
  const { t } = o;
  const peut = usePeut();
  const l = libelles(o);
  const lecture = useLecture<ClotureDetail>('admin_reservation_cloture', { reservation: id });
  const [issue, setIssue] = useState<'realisee' | 'non_realisee' | null>(null);

  return (
    <Charge {...lecture}>
      {({ etat, historique, chaine, dossier, verification }) => {
        const close = ['cloturee', 'cloturee_avec_litige', 'cloturee_par_equipe'].includes(etat.etat_cloture);
        const decidable = peut('bookings.manage') && !close && (statut === 'confirmee' || statut === 'terminee')
          && !etat.raisons.includes('LITIGE_ACTIF') && etat.etat_prestation !== 'a_venir';
        return (
          <>
            <section className="carte">
              <h2>{t('Clôture')}</h2>
              <dl className="proprietes">
                <dt>{t('Prestation')}</dt>
                <dd>{l.prestation[etat.etat_prestation] ?? etat.etat_prestation}</dd>
                <dt>{t('Clôture')}</dt>
                <dd>{l.cloture[etat.etat_cloture] ?? etat.etat_cloture}</dd>
                {etat.declaree_terminee_le ? (
                  <>
                    <dt>{t('Déclarée terminée')}</dt>
                    <dd>
                      {o.dateHeure(etat.declaree_terminee_le)}
                      {etat.declaree_par ? ` · ${l.methode[etat.declaree_par] ?? etat.declaree_par}` : ''}
                    </dd>
                  </>
                ) : null}
                {etat.validation_echeance && etat.etat_prestation === 'declaree_terminee' ? (
                  <>
                    <dt>{t('Échéance du client')}</dt>
                    <dd>{o.dateHeure(etat.validation_echeance)}</dd>
                  </>
                ) : null}
                {etat.validee_le ? (
                  <>
                    <dt>{t('Confirmée')}</dt>
                    <dd>
                      {o.dateHeure(etat.validee_le)}
                      {etat.validation_methode ? ` · ${l.methode[etat.validation_methode] ?? etat.validation_methode}` : ''}
                    </dd>
                  </>
                ) : null}
              </dl>
              {etat.raisons.length && !close ? (
                <>
                  <h3>{t('Ce qui manque pour clôturer')}</h3>
                  <ul>
                    {etat.raisons.map((r) => (
                      <li key={r}>{l.raison[r] ?? r}</li>
                    ))}
                  </ul>
                </>
              ) : null}
              {dossier ? (
                <>
                  <h3>{t('Dossier de clôture')}</h3>
                  <dl className="proprietes">
                    <dt>{t('Identifiant')}</dt>
                    <dd className="chiffres">{dossier.identifiant}</dd>
                    <dt>{t('Clôturée le')}</dt>
                    <dd>{o.dateHeure(dossier.cloturee_le)}</dd>
                    <dt>{t('Issue')}</dt>
                    <dd>
                      {l.issue[dossier.issue] ?? dossier.issue} · {l.mode[dossier.mode] ?? dossier.mode}
                    </dd>
                    <dt>{t('Montant final')}</dt>
                    <dd className="chiffres">{dossier.montant_final_fcfa !== null ? o.fcfa(dossier.montant_final_fcfa) : '—'}</dd>
                    <dt>{t('Empreinte du dossier')}</dt>
                    <dd>
                      <Empreinte valeur={dossier.hash_paquet} />
                    </dd>
                    <dt>{t('Vérification')}</dt>
                    <dd>
                      <span className={`statut ${verification.intact ? 'actif' : 'suspendu'}`}>
                        {verification.intact ? t('Intact') : t('Altéré')}
                      </span>
                    </dd>
                  </dl>
                </>
              ) : null}
              {decidable ? (
                <div className="ligne">
                  <button className="bouton vide petit" onClick={() => setIssue('realisee')}>
                    {t('Clôturer : prestation réalisée')}
                  </button>
                  <button className="bouton danger petit" onClick={() => setIssue('non_realisee')}>
                    {t('Clôturer : prestation non réalisée')}
                  </button>
                </div>
              ) : null}
            </section>

            <section className="carte">
              <h2>{t('Historique certifié')}</h2>
              <p className="secondaire petit">
                <span className={`statut ${chaine.intacte ? 'actif' : 'suspendu'}`}>
                  {chaine.intacte ? t('Chaîne intacte') : t('Chaîne rompue au rang {rang}', { rang: chaine.rupture_rang ?? '?' })}
                </span>{' '}
                {t('{n} événements, chacun portant l’empreinte du précédent.', { n: chaine.evenements })}
              </p>
              <div className="tableau-conteneur">
                <table className="tableau">
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>{t('Événement')}</th>
                      <th>{t('Quand')}</th>
                      <th>{t('Qui')}</th>
                      <th>{t('Adresse IP')}</th>
                      <th>{t('Empreinte')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {historique.map((e) => (
                      <tr key={e.rang}>
                        <td className="chiffres">{e.rang}</td>
                        <td>
                          {l.evenement[e.type] ?? e.type}
                          {e.methode ? <span className="tertiaire"> · {l.methode[e.methode] ?? e.methode}</span> : null}
                        </td>
                        <td className="chiffres">{o.dateHeure(e.le)}</td>
                        <td title={e.agent ?? undefined}>{l.role[e.role] ?? e.role}</td>
                        <td className="chiffres">{e.ip ?? '—'}</td>
                        <td>
                          <Empreinte valeur={e.hash} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <Confirmation
              ouverte={issue !== null}
              titre={issue === 'non_realisee' ? t('Clôturer : prestation non réalisée ?') : t('Clôturer : prestation réalisée ?')}
              texte={
                issue === 'non_realisee'
                  ? t('La réservation est annulée et clôturée. Le dossier est figé et inscrit dans l’historique ; la décision est définitive.')
                  : t('La prestation est confirmée et la réservation clôturée. Le client peut laisser un avis. La décision est définitive.')
              }
              libelleConfirmer={t('Clôturer')}
              danger={issue === 'non_realisee'}
              raison="obligatoire"
              fermer={() => setIssue(null)}
              executer={async (raison) => {
                const { error } = await appeler('admin_cloturer_reservation', { reservation: id, issue, raison });
                if (error) return messageErreur(o, error);
                lecture.recharger();
                apresDecision();
                return null;
              }}
            />
          </>
        );
      }}
    </Charge>
  );
}
