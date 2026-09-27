'use client';
import { useOutils } from '@/components/Langue';
import { useLecture, type Page } from '../_lib/rpc';
import { useFiltres, useSaisieDifferee, ouNull } from '../_lib/url';
import { libelleAction, libelleResultat, libelleRole } from '../_lib/libelles';
import { Charge, Garde, Vide } from '../_composants/Etats';
import { Pagination } from '../_composants/Pagination';
import { BoutonExport } from '../_composants/Export';

type Ligne = {
  id: number; created_at: string; acteur_id: string | null; acteur_nom: string | null; acteur_role: string | null;
  action: string; ressource: string; ressource_id: string | null; ip: string | null; agent: string | null;
  avant: unknown; apres: unknown; raison: string | null; resultat: string;
};

const ACTIONS = [
  'prestataire.valider', 'prestataire.demander_correction', 'compte.suspendre', 'compte.reactiver', 'compte.bloquer',
  'compte.debloquer', 'contact.consulter', 'document.consulter', 'reservation.annuler', 'equipe.ajouter',
  'equipe.changer_role', 'equipe.retirer', 'signalement.consulter', 'signalement.en_cours', 'signalement.traite',
  'signalement.rejete', 'avis.masquer', 'avis.restaurer', 'catalogue.creer', 'catalogue.modifier', 'catalogue.activer',
  'catalogue.desactiver', 'prestation.activer', 'prestation.desactiver', 'zone.activer', 'zone.desactiver',
  'litige.message', 'litige.note_interne', 'litige.en_examen', 'litige.attente_infos', 'litige.resolu', 'litige.rejete',
  'donnees.consigner', 'donnees.en_cours', 'donnees.traitee', 'donnees.refusee', 'donnees.exporter', 'sessions.revoquer',
  'parametre.modifier', 'export.utilisateurs', 'export.prestataires', 'export.reservations', 'export.journal',
];

function lienRessource(ressource: string, id: string | null) {
  if (!id) return null;
  if (ressource === 'profil') return `/admin/utilisateurs/${id}`;
  if (ressource === 'prestataire') return `/admin/prestataires/${id}`;
  if (ressource === 'reservation') return `/admin/reservations/${id}`;
  if (ressource === 'signalement') return `/admin/moderation/${id}`;
  if (ressource === 'avis') return '/admin/avis';
  if (ressource === 'categorie') return '/admin/catalogue';
  if (ressource === 'region') return '/admin/zones';
  if (ressource === 'litige') return `/admin/litiges/${id}`;
  if (ressource === 'demande_donnees') return '/admin/donnees?statut=toutes';
  if (ressource === 'parametre') return '/admin/parametres';
  return null;
}

/** Navigateur lisible à partir de l'en-tête User-Agent (sans le détailler). */
function navigateur(agent: string | null): string {
  if (!agent) return '—';
  const nom = /Edg\//.test(agent) ? 'Edge' : /Chrome\//.test(agent) ? 'Chrome' : /Firefox\//.test(agent) ? 'Firefox' : /Safari\//.test(agent) ? 'Safari' : /Deno|node/i.test(agent) ? 'Serveur' : 'Autre';
  const systeme = /iPhone|iPad/.test(agent) ? 'iOS' : /Android/.test(agent) ? 'Android' : /Mac OS/.test(agent) ? 'macOS' : /Windows/.test(agent) ? 'Windows' : /Linux/.test(agent) ? 'Linux' : '';
  return [nom, systeme].filter(Boolean).join(' · ');
}

export default function Journal() {
  const o = useOutils();
  const { t } = o;
  const { valeurs, page, changer } = useFiltres(['q', 'action', 'ressource', 'id', 'du', 'au'] as const);
  const [saisie, setSaisie] = useSaisieDifferee(valeurs.q, (q) => changer({ q }));
  const lecture = useLecture<Page<Ligne>>('admin_journal', {
    recherche: ouNull(valeurs.q),
    filtre_action: ouNull(valeurs.action),
    filtre_ressource: ouNull(valeurs.ressource),
    ressource_id: ouNull(valeurs.id),
    du: ouNull(valeurs.du),
    au: ouNull(valeurs.au),
    page,
    taille: 50,
  });
  const ressources: Record<string, string> = {
    profil: t('Compte'),
    prestataire: t('Prestataire'),
    reservation: t('Réservation'),
    signalement: t('Signalement'),
    avis: t('Avis'),
    categorie: t('Catégorie'),
    region: t('Région'),
    litige: t('Litige'),
    demande_donnees: t('Demande sur les données'),
    parametre: t('Paramètre'),
    export: t('Export'),
  };

  return (
    <Garde permission="audit.read">
      <div className="entete-page">
        <div className="pile">
          <h1>{t('Journal d’audit')}</h1>
          <p className="secondaire">{t('Toutes les actions de l’équipe. Le journal ne peut être ni modifié ni effacé, y compris par un administrateur.')}</p>
        </div>
        <BoutonExport type="journal" du={valeurs.du} au={valeurs.au} />
      </div>
      <div className="filtres" role="search">
        <label className="champ large">
          {t('Rechercher')}
          <input className="saisie" type="search" value={saisie} onChange={(e) => setSaisie(e.target.value)} placeholder={t('Auteur, raison, identifiant')} />
        </label>
        <label className="champ">
          {t('Action')}
          <select className="saisie" value={valeurs.action} onChange={(e) => changer({ action: e.target.value })}>
            <option value="">{t('Toutes')}</option>
            {ACTIONS.map((a) => (
              <option key={a} value={a}>
                {libelleAction(o, a)}
              </option>
            ))}
          </select>
        </label>
        <label className="champ">
          {t('Ressource')}
          <select className="saisie" value={valeurs.ressource} onChange={(e) => changer({ ressource: e.target.value })}>
            <option value="">{t('Toutes')}</option>
            {Object.entries(ressources).map(([cle, libelle]) => (
              <option key={cle} value={cle}>
                {libelle}
              </option>
            ))}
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
            <Vide titre={t('Aucune entrée')} texte={t('Aucune action ne correspond à ces critères.')} />
          ) : (
            <>
              <div className="tableau-conteneur">
                <table className="tableau">
                  <thead>
                    <tr>
                      <th scope="col">{t('Date')}</th>
                      <th scope="col">{t('Action')}</th>
                      <th scope="col">{t('Auteur')}</th>
                      <th scope="col">{t('Ressource')}</th>
                      <th scope="col">{t('Raison')}</th>
                      <th scope="col">{t('Résultat')}</th>
                      <th scope="col">{t('Origine')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.lignes.map((l) => {
                      const lien = lienRessource(l.ressource, l.ressource_id);
                      return (
                        <tr key={l.id}>
                          <td data-label={t('Date')} className="chiffres">{o.dateHeure(l.created_at)}</td>
                          <td className="principal" data-label={t('Action')}>
                            <strong>{libelleAction(o, l.action)}</strong>
                            {l.avant || l.apres ? (
                              <details className="tertiaire">
                                <summary>{t('Avant / après')}</summary>
                                <pre style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{JSON.stringify({ avant: l.avant, apres: l.apres }, null, 1)}</pre>
                              </details>
                            ) : null}
                          </td>
                          <td data-label={t('Auteur')}>
                            {l.acteur_nom ?? t('Système')}
                            {l.acteur_role ? <div className="tertiaire">{libelleRole(o, l.acteur_role)}</div> : null}
                          </td>
                          <td data-label={t('Ressource')}>
                            {lien ? (
                              <a className="lien" href={lien}>
                                {ressources[l.ressource] ?? l.ressource}
                              </a>
                            ) : (
                              ressources[l.ressource] ?? l.ressource
                            )}
                          </td>
                          <td data-label={t('Raison')}>{l.raison ?? '—'}</td>
                          <td data-label={t('Résultat')}>
                            <span className={`statut ${l.resultat}`}>{libelleResultat(o, l.resultat)}</span>
                          </td>
                          <td data-label={t('Origine')} className="tertiaire">
                            {l.ip ?? '—'}
                            <div>{navigateur(l.agent)}</div>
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
    </Garde>
  );
}
