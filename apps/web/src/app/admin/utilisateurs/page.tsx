'use client';
import Link from 'next/link';
import { useOutils } from '@/components/Langue';
import { useLecture, type Page } from '../_lib/rpc';
import { useFiltres, useSaisieDifferee, ouNull } from '../_lib/url';
import { libelleRoleMarche, nombre } from '../_lib/libelles';
import { Charge, Garde, Vide } from '../_composants/Etats';
import { Pagination } from '../_composants/Pagination';
import { BoutonExport } from '../_composants/Export';
import { StatutCompte } from '../_composants/Elements';

type Ligne = {
  id: string; nom: string | null; email: string; role: string; statut: string; inscrit_le: string;
  derniere_connexion: string | null; equipe: boolean; nb_reservations: number; depenses_declarees: number;
};

export default function Utilisateurs() {
  const o = useOutils();
  const { t } = o;
  const { valeurs, page, changer } = useFiltres(['q', 'role', 'statut', 'tri'] as const);
  const [saisie, setSaisie] = useSaisieDifferee(valeurs.q, (q) => changer({ q }));
  const lecture = useLecture<Page<Ligne>>('admin_utilisateurs', {
    recherche: ouNull(valeurs.q),
    filtre_role: ouNull(valeurs.role),
    filtre_statut: ouNull(valeurs.statut),
    tri: valeurs.tri || 'recent',
    page,
    taille: 25,
  });
  const titre = valeurs.role === 'client' ? t('Clients') : valeurs.role === 'prestataire' ? t('Comptes prestataires') : t('Utilisateurs');

  return (
    <Garde permission="users.read">
      <div className="entete-page">
        <div className="pile">
          <h1>{titre}</h1>
          <p className="secondaire">{t('Comptes de la plateforme. Les montants sont déclaratifs.')}</p>
        </div>
        <BoutonExport type="utilisateurs" />
      </div>

      <div className="filtres" role="search">
        <label className="champ large">
          {t('Rechercher')}
          <input className="saisie" type="search" value={saisie} onChange={(e) => setSaisie(e.target.value)} placeholder={t('Nom ou e-mail')} />
        </label>
        <label className="champ">
          {t('Rôle')}
          <select className="saisie" value={valeurs.role} onChange={(e) => changer({ role: e.target.value })}>
            <option value="">{t('Tous')}</option>
            <option value="client">{t('Client')}</option>
            <option value="prestataire">{t('Prestataire')}</option>
            <option value="admin">{t('Équipe Presta Konnect')}</option>
          </select>
        </label>
        <label className="champ">
          {t('Statut')}
          <select className="saisie" value={valeurs.statut} onChange={(e) => changer({ statut: e.target.value })}>
            <option value="">{t('Tous')}</option>
            <option value="actif">{t('Actif')}</option>
            <option value="sanctionne">{t('Suspendu ou bloqué')}</option>
            <option value="suspendu">{t('Suspendu')}</option>
            <option value="bloque">{t('Bloqué')}</option>
          </select>
        </label>
        <label className="champ">
          {t('Trier par')}
          <select className="saisie" value={valeurs.tri || 'recent'} onChange={(e) => changer({ tri: e.target.value })}>
            <option value="recent">{t('Inscription récente')}</option>
            <option value="ancien">{t('Inscription ancienne')}</option>
            <option value="connexion">{t('Dernière connexion')}</option>
            <option value="nom">{t('Nom')}</option>
          </select>
        </label>
      </div>

      <Charge {...lecture}>
        {(d) =>
          d.lignes.length === 0 ? (
            <Vide titre={t('Aucun compte')} texte={t('Aucun compte ne correspond à ces critères.')} />
          ) : (
            <>
              <div className="tableau-conteneur">
                <table className="tableau">
                  <thead>
                    <tr>
                      <th scope="col">{t('Nom')}</th>
                      <th scope="col">{t('Rôle')}</th>
                      <th scope="col">{t('Statut')}</th>
                      <th scope="col">{t('Inscription')}</th>
                      <th scope="col">{t('Dernière connexion')}</th>
                      <th scope="col" className="nombre">{t('Réservations')}</th>
                      <th scope="col" className="nombre">{t('Dépenses déclarées')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.lignes.map((u) => (
                      <tr key={u.id}>
                        <td className="principal" data-label={t('Nom')}>
                          <Link className="lien-ligne" href={`/admin/utilisateurs/${u.id}`}>
                            {u.nom ?? t('Sans nom')}
                          </Link>
                          <div className="tertiaire coupe">{u.email}</div>
                        </td>
                        <td data-label={t('Rôle')}>
                          {libelleRoleMarche(o, u.role)}
                          {u.equipe ? <span className="tertiaire"> · {t('équipe')}</span> : null}
                        </td>
                        <td data-label={t('Statut')}>
                          <StatutCompte statut={u.statut} />
                        </td>
                        <td data-label={t('Inscription')}>{o.dateCourte(u.inscrit_le)}</td>
                        <td data-label={t('Dernière connexion')}>{u.derniere_connexion ? o.dateHeure(u.derniere_connexion) : '—'}</td>
                        <td className="nombre" data-label={t('Réservations')}>{nombre(o, u.nb_reservations)}</td>
                        <td className="nombre" data-label={t('Dépenses déclarées')}>{o.fcfa(u.depenses_declarees)}</td>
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
