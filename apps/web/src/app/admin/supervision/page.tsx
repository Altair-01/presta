'use client';
import { useState } from 'react';
import { useOutils } from '@/components/Langue';
import { useLecture } from '../_lib/rpc';
import { nombre } from '../_lib/libelles';
import { Charge, Garde } from '../_composants/Etats';

type Groupe = {
  empreinte: string;
  message: string;
  pile: string | null;
  adresse: string | null;
  source: 'site' | 'serveur' | 'appli';
  plateformes: string[];
  versions: string[];
  nombre: number;
  personnes: number;
  premiere: string;
  derniere: string;
};
type Supervision = {
  total: number;
  derniere_heure: number;
  seuil: number;
  erreurs: Groupe[];
  alertes: { type: string; resume: string; le: string }[];
};

/**
 * Supervision (ANO-014) : erreurs du site et de l'application, regroupées, et
 * alertes envoyées aux Super Admins. Rien n'y identifie une personne : le
 * serveur masque e-mails, numéros, identifiants et jetons.
 */
export default function PageSupervision() {
  const o = useOutils();
  const { t } = o;
  const [jours, setJours] = useState(7);
  const lecture = useLecture<Supervision>('admin_supervision', { jours });
  const [ouverte, setOuverte] = useState<string | null>(null);
  const sources: Record<Groupe['source'], string> = { site: t('Site (navigateur)'), serveur: t('Site (serveur)'), appli: t('Application') };
  const types: Record<string, string> = {
    pic_erreurs: t('Pic d’erreurs'),
    erreur_nouvelle: t('Nouvelle erreur'),
    refus_permissions: t('Refus de permission en série'),
    equipe: t('Changement dans l’équipe'),
    authentification: t('Authentification'),
  };

  return (
    <Garde permission="security.read">
      <div className="entete-page">
        <div className="pile">
          <h1>{t('Supervision')}</h1>
          <p className="secondaire">
            {t('Erreurs du site et de l’application, et alertes envoyées par e-mail aux Super Admins. Vérification toutes les 15 minutes ; erreurs conservées 30 jours.')}
          </p>
        </div>
        <label className="champ">
          {t('Période')}
          <select className="saisie" value={jours} onChange={(e) => setJours(Number(e.target.value))}>
            <option value={1}>{t('24 heures')}</option>
            <option value={7}>{t('7 jours')}</option>
            <option value={30}>{t('30 jours')}</option>
          </select>
        </label>
      </div>
      <Charge {...lecture}>
        {(d) => (
          <>
            <div className="indicateurs">
              <div className="indicateur">
                <span className="valeur">{nombre(o, d.total)}</span>
                <span className="nom">{t('Erreurs sur la période')}</span>
              </div>
              <div className="indicateur">
                <span className="valeur">{nombre(o, d.derniere_heure)}</span>
                <span className="nom">{t('Dans la dernière heure')}</span>
                <span className="definition">{t('Alerte à partir de {n}', { n: d.seuil })}</span>
              </div>
              <div className="indicateur">
                <span className="valeur">{nombre(o, d.erreurs.length)}</span>
                <span className="nom">{t('Erreurs différentes')}</span>
              </div>
            </div>

            <section className="pile">
              <h2>{t('Alertes envoyées')}</h2>
              {d.alertes.length === 0 ? (
                <p className="secondaire">{t('Aucune alerte sur la période.')}</p>
              ) : (
                <ul className="pile" style={{ margin: 0, paddingLeft: 18 }}>
                  {d.alertes.map((a, i) => (
                    <li key={i}>
                      <strong>{types[a.type] ?? a.type}</strong> · <span className="tertiaire">{o.dateHeure(a.le)}</span>
                      <div className="secondaire">{a.resume}</div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="pile">
              <h2>{t('Erreurs')}</h2>
              {d.erreurs.length === 0 ? (
                <p className="secondaire">{t('Aucune erreur remontée sur la période.')}</p>
              ) : (
                <div className="tableau-conteneur">
                  <table className="tableau">
                    <thead>
                      <tr>
                        <th scope="col">{t('Erreur')}</th>
                        <th scope="col">{t('Source')}</th>
                        <th scope="col">{t('Fois')}</th>
                        <th scope="col">{t('Personnes')}</th>
                        <th scope="col">{t('Dernière')}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {d.erreurs.map((g) => (
                        <tr key={g.empreinte}>
                          <td className="principal" data-label={t('Erreur')}>
                            <div style={{ wordBreak: 'break-word' }}>{g.message}</div>
                            {g.adresse ? <div className="tertiaire coupe">{g.adresse}</div> : null}
                            {g.pile ? (
                              <button className="lien-compact" onClick={() => setOuverte(ouverte === g.empreinte ? null : g.empreinte)} aria-expanded={ouverte === g.empreinte}>
                                {ouverte === g.empreinte ? t('Masquer la pile') : t('Voir la pile')}
                              </button>
                            ) : null}
                            {ouverte === g.empreinte && g.pile ? (
                              <pre className="petit" style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', margin: '6px 0 0', maxHeight: 280, overflow: 'auto' }}>
                                {g.pile}
                              </pre>
                            ) : null}
                          </td>
                          <td data-label={t('Source')}>
                            {sources[g.source]}
                            {g.versions.length ? <div className="tertiaire">{g.versions.join(', ')}</div> : null}
                          </td>
                          <td data-label={t('Fois')}>{nombre(o, g.nombre)}</td>
                          <td data-label={t('Personnes')}>{nombre(o, g.personnes)}</td>
                          <td data-label={t('Dernière')}>{o.dateHeure(g.derniere)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <p className="note-source">
                {t('« Personnes » : comptes connectés qui l’ont rencontrée ; les visiteurs ne sont pas comptés. Une même erreur est notée 20 fois au plus par 10 minutes.')}
              </p>
            </section>
          </>
        )}
      </Charge>
    </Garde>
  );
}
