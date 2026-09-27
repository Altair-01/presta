'use client';
import Link from 'next/link';
import { useOutils } from '@/components/Langue';
import { useLecture, type Page } from '../_lib/rpc';
import { useFiltres, useSaisieDifferee, ouNull } from '../_lib/url';
import { useFamilles, useRegions } from '../_lib/catalogue';
import { nombre } from '../_lib/libelles';
import { Charge, Garde, Vide } from '../_composants/Etats';
import { Pagination } from '../_composants/Pagination';
import { BoutonExport } from '../_composants/Export';
import { StatutCompte, StatutVerification } from '../_composants/Elements';

type Ligne = {
  id: string; profil_id: string; nom: string; metier: string; famille: string | null; ville: string; region: string | null;
  verifie: boolean; verification: string | null; soumise_le: string | null; statut: string; inscrit_le: string;
  derniere_connexion: string | null; note: number | null; nb_avis: number; nb_reservations: number; revenus_declares: number;
};

export default function Prestataires() {
  const o = useOutils();
  const { t } = o;
  const { valeurs, page, changer } = useFiltres(['q', 'verification', 'statut', 'famille', 'region', 'tri'] as const);
  const [saisie, setSaisie] = useSaisieDifferee(valeurs.q, (q) => changer({ q }));
  const familles = useFamilles();
  const regions = useRegions();
  const lecture = useLecture<Page<Ligne>>('admin_prestataires', {
    recherche: ouNull(valeurs.q),
    verification: ouNull(valeurs.verification),
    filtre_statut: ouNull(valeurs.statut),
    famille: ouNull(valeurs.famille),
    filtre_region: ouNull(valeurs.region),
    tri: valeurs.tri || 'recent',
    page,
    taille: 25,
  });
  const raccourcis: [string, string][] = [
    ['', t('Tous')],
    ['soumise', t('À examiner')],
    ['verifie', t('Vérifiés')],
    ['refusee', t('Correction demandée')],
    ['brouillon', t('Dossier en préparation')],
    ['aucune', t('Sans dossier')],
  ];

  return (
    <Garde permission="providers.read">
      <div className="entete-page">
        <div className="pile">
          <h1>{t('Prestataires')}</h1>
          <p className="secondaire">{t('Fiches, vérifications et activité. Les revenus sont déclaratifs.')}</p>
        </div>
        <BoutonExport type="prestataires" />
      </div>

      <div className="puces" role="group" aria-label={t('Vérification')}>
        {raccourcis.map(([v, libelle]) => (
          <button
            key={v || 'tous'}
            className="puce"
            aria-pressed={valeurs.verification === v}
            onClick={() => changer({ verification: v, tri: v === 'soumise' ? 'soumission' : null })}
          >
            {libelle}
          </button>
        ))}
      </div>

      <div className="filtres" role="search">
        <label className="champ large">
          {t('Rechercher')}
          <input className="saisie" type="search" value={saisie} onChange={(e) => setSaisie(e.target.value)} placeholder={t('Entreprise ou e-mail')} />
        </label>
        <label className="champ">
          {t('Statut du compte')}
          <select className="saisie" value={valeurs.statut} onChange={(e) => changer({ statut: e.target.value })}>
            <option value="">{t('Tous')}</option>
            <option value="actif">{t('Actif')}</option>
            <option value="suspendu">{t('Suspendu')}</option>
            <option value="bloque">{t('Bloqué')}</option>
          </select>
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
          {t('Région')}
          <select className="saisie" value={valeurs.region} onChange={(e) => changer({ region: e.target.value })}>
            <option value="">{t('Toutes')}</option>
            {regions.map((r) => (
              <option key={r.code} value={r.code}>
                {r.nom}
              </option>
            ))}
          </select>
        </label>
        <label className="champ">
          {t('Trier par')}
          <select className="saisie" value={valeurs.tri || 'recent'} onChange={(e) => changer({ tri: e.target.value })}>
            <option value="recent">{t('Inscription récente')}</option>
            <option value="soumission">{t('Dossier le plus ancien')}</option>
            <option value="note">{t('Note')}</option>
            <option value="nom">{t('Nom')}</option>
          </select>
        </label>
      </div>

      <Charge {...lecture}>
        {(d) =>
          d.lignes.length === 0 ? (
            <Vide titre={t('Aucun prestataire')} texte={t('Aucune fiche ne correspond à ces critères.')} />
          ) : (
            <>
              <div className="tableau-conteneur">
                <table className="tableau">
                  <thead>
                    <tr>
                      <th scope="col">{t('Prestataire')}</th>
                      <th scope="col">{t('Localisation')}</th>
                      <th scope="col">{t('Vérification')}</th>
                      <th scope="col">{t('Compte')}</th>
                      <th scope="col" className="nombre">{t('Réservations')}</th>
                      <th scope="col" className="nombre">{t('Note')}</th>
                      <th scope="col" className="nombre">{t('Revenus déclarés')}</th>
                      <th scope="col">{t('Inscription')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.lignes.map((p) => (
                      <tr key={p.id}>
                        <td className="principal" data-label={t('Prestataire')}>
                          <Link className="lien-ligne" href={`/admin/prestataires/${p.id}`}>
                            {p.nom}
                          </Link>
                          <div className="tertiaire">
                            {o.catalogue(p.metier)}
                            {p.famille ? ` · ${o.catalogue(p.famille)}` : ''}
                          </div>
                        </td>
                        <td data-label={t('Localisation')}>
                          {p.ville || '—'}
                          {p.region ? <div className="tertiaire">{p.region}</div> : null}
                        </td>
                        <td data-label={t('Vérification')}>
                          <StatutVerification statut={p.verification} verifie={p.verifie} />
                          {p.verification === 'soumise' && p.soumise_le ? (
                            <div className="tertiaire">{t('depuis le {date}', { date: o.dateCourte(p.soumise_le) })}</div>
                          ) : null}
                        </td>
                        <td data-label={t('Compte')}>
                          <StatutCompte statut={p.statut} />
                        </td>
                        <td className="nombre" data-label={t('Réservations')}>{nombre(o, p.nb_reservations)}</td>
                        <td className="nombre" data-label={t('Note')}>
                          {p.note !== null ? `${p.note}/5` : '—'}
                          {p.nb_avis ? <div className="tertiaire">{t('{n} avis', { n: p.nb_avis })}</div> : null}
                        </td>
                        <td className="nombre" data-label={t('Revenus déclarés')}>{o.fcfa(p.revenus_declares)}</td>
                        <td data-label={t('Inscription')}>{o.dateCourte(p.inscrit_le)}</td>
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
    </Garde>
  );
}
