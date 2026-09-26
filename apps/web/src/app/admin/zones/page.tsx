'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useOutils } from '@/components/Langue';
import { appeler, useLecture } from '../_lib/rpc';
import { usePeut } from '../_lib/contexte';
import { nombre } from '../_lib/libelles';
import { Charge, Garde } from '../_composants/Etats';
import { Confirmation } from '../_composants/Confirmation';
import { messageErreur } from '../_composants/Elements';

type Region = {
  code: string; nom: string; ordre: number; actif: boolean; prestataires: number; actifs: number; reservations_90j: number;
  localites: { ville: string; quartier: string | null; prestataires: number }[];
  zones_intervention: string[];
};

/**
 * Zones : les 14 régions de la plateforme ; en dessous, les villes, quartiers
 * et zones d'intervention tels que les fiches les déclarent. Aucun découpage
 * (département, commune) n'est inventé.
 */
export default function Zones() {
  const o = useOutils();
  const { t } = o;
  const peut = usePeut();
  const lecture = useLecture<Region[]>('admin_zones', {});
  const [cible, setCible] = useState<Region | null>(null);

  return (
    <Garde permission={['catalog.read', 'zones.write']}>
      <div className="entete-page">
        <div className="pile">
          <h1>{t('Zones')}</h1>
          <p className="secondaire">{t('Sénégal → régions. Villes, quartiers et zones d’intervention viennent des fiches des prestataires.')}</p>
        </div>
      </div>
      <p className="note-source">
        {t('Désactiver une région la retire des choix des applications et de la recherche (versions installées comprises). Les départements et communes ne sont pas gérés : la plateforme ne les utilise pas.')}
      </p>
      <Charge {...lecture}>
        {(regions) => (
          <div className="tableau-conteneur">
            <table className="tableau">
              <thead>
                <tr>
                  <th scope="col">{t('Région')}</th>
                  <th scope="col" className="nombre">{t('Prestataires actifs')}</th>
                  <th scope="col" className="nombre">{t('Réservations (90 j)')}</th>
                  <th scope="col">{t('Localités déclarées')}</th>
                  <th scope="col">{t('État')}</th>
                  <th scope="col">
                    <span className="visuellement-cache">{t('Actions')}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {regions.map((r) => (
                  <tr key={r.code}>
                    <td className="principal" data-label={t('Région')}>
                      <strong>{r.nom}</strong>
                    </td>
                    <td className="nombre" data-label={t('Prestataires actifs')}>
                      <Link className="lien" href={`/admin/prestataires?region=${r.code}`}>
                        {t('{v} / {n}', { v: r.actifs, n: r.prestataires })}
                      </Link>
                    </td>
                    <td className="nombre" data-label={t('Réservations (90 j)')}>{nombre(o, r.reservations_90j)}</td>
                    <td data-label={t('Localités déclarées')}>
                      {r.localites.length === 0 ? (
                        <span className="tertiaire">—</span>
                      ) : (
                        <details>
                          <summary className="petit">{t('{n} localité(s)', { n: r.localites.length })}</summary>
                          <ul className="petit secondaire" style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                            {r.localites.map((l) => (
                              <li key={`${l.ville}-${l.quartier}`}>
                                {[l.quartier, l.ville].filter(Boolean).join(', ')} · {l.prestataires}
                              </li>
                            ))}
                          </ul>
                          {r.zones_intervention.length ? (
                            <p className="tertiaire" style={{ marginTop: 6 }}>
                              {t('Zones d’intervention : {zones}', { zones: r.zones_intervention.join(', ') })}
                            </p>
                          ) : null}
                        </details>
                      )}
                    </td>
                    <td data-label={t('État')}>{r.actif ? <span className="statut actif">{t('Active')}</span> : <span className="statut annulee">{t('Désactivée')}</span>}</td>
                    <td data-label={t('Actions')}>
                      {peut('zones.write') ? (
                        <button className={`bouton ${r.actif ? 'danger' : 'vide'} petit`} onClick={() => setCible(r)}>
                          {r.actif ? t('Désactiver') : t('Activer')}
                        </button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Charge>
      {cible ? (
        <Confirmation
          ouverte
          titre={cible.actif ? t('Désactiver « {nom} » ?', { nom: cible.nom }) : t('Activer « {nom} » ?', { nom: cible.nom })}
          texte={
            cible.actif
              ? t('{n} prestataire(s) actif(s) de cette région ne seront plus trouvables tant qu’elle reste désactivée.', { n: cible.actifs })
              : t('La région réapparaît dans les applications et la recherche.')
          }
          libelleConfirmer={cible.actif ? t('Désactiver') : t('Activer')}
          danger={cible.actif}
          raison={cible.actif ? 'obligatoire' : 'facultative'}
          fermer={() => setCible(null)}
          executer={async (raison) => {
            const { error } = await appeler('admin_activer_region', { code: cible.code, actif: !cible.actif, raison });
            if (error) return messageErreur(o, error);
            lecture.recharger();
            return null;
          }}
        />
      ) : null}
    </Garde>
  );
}
