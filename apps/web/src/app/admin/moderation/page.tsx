'use client';
import Link from 'next/link';
import { useOutils } from '@/components/Langue';
import { useLecture, type Page } from '../_lib/rpc';
import { useFiltres, ouNull } from '../_lib/url';
import { libelleCible, libelleGravite, libelleMotif, libelleRoleMarche, libelleStatutSignalement, nombre } from '../_lib/libelles';
import { Charge, Garde, Vide } from '../_composants/Etats';
import { Pagination } from '../_composants/Pagination';
import { StatutCompte } from '../_composants/Elements';

type Ligne = {
  id: string; cree_le: string; cible_type: string; cible_id: string; cible: string | null; cible_profil_id: string | null;
  cible_profil: string | null; cible_profil_statut: string | null; motif: string; gravite: string; statut: string;
  auteur: string | null; meme_cible: number;
};

/** File de modération : les plus graves d'abord, puis les plus anciens. */
export default function Moderation() {
  const o = useOutils();
  const { t } = o;
  const { valeurs, page, changer } = useFiltres(['statut', 'gravite', 'type'] as const);
  const statut = valeurs.statut || 'actifs';
  const lecture = useLecture<Page<Ligne>>('admin_signalements', {
    filtre_statut: statut === 'tous' ? null : statut,
    gravite: ouNull(valeurs.gravite),
    filtre_type: ouNull(valeurs.type),
    page,
    taille: 25,
  });

  return (
    <Garde permission="moderation.read">
      <div className="entete-page">
        <div className="pile">
          <h1>{t('Modération')}</h1>
          <p className="secondaire">{t('Signalements envoyés par les utilisateurs. Les plus graves d’abord, puis les plus anciens.')}</p>
        </div>
      </div>
      <div className="filtres">
        <label className="champ">
          {t('Statut')}
          <select className="saisie" value={statut} onChange={(e) => changer({ statut: e.target.value === 'actifs' ? null : e.target.value })}>
            <option value="actifs">{t('À traiter')}</option>
            <option value="ouvert">{t('Ouvert')}</option>
            <option value="en_cours">{t('En cours')}</option>
            <option value="traite">{t('Traité')}</option>
            <option value="rejete">{t('Rejeté')}</option>
            <option value="tous">{t('Tous')}</option>
          </select>
        </label>
        <label className="champ">
          {t('Gravité')}
          <select className="saisie" value={valeurs.gravite} onChange={(e) => changer({ gravite: e.target.value })}>
            <option value="">{t('Toutes')}</option>
            {['critique', 'haute', 'moyenne', 'faible'].map((g) => (
              <option key={g} value={g}>
                {libelleGravite(o, g)}
              </option>
            ))}
          </select>
        </label>
        <label className="champ">
          {t('Type')}
          <select className="saisie" value={valeurs.type} onChange={(e) => changer({ type: e.target.value })}>
            <option value="">{t('Tous')}</option>
            {['prestataire', 'avis', 'message', 'profil'].map((c) => (
              <option key={c} value={c}>
                {libelleCible(o, c)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="note-source">{t('La gravité sert à prioriser le traitement ; elle n’est jamais visible des utilisateurs.')}</p>
      <Charge {...lecture}>
        {(d) =>
          d.lignes.length === 0 ? (
            <Vide titre={t('Aucun signalement')} texte={statut === 'actifs' ? t('Rien à traiter pour le moment.') : t('Aucun signalement ne correspond à ces critères.')} />
          ) : (
            <>
              <div className="tableau-conteneur">
                <table className="tableau">
                  <thead>
                    <tr>
                      <th scope="col">{t('Signalement')}</th>
                      <th scope="col">{t('Gravité')}</th>
                      <th scope="col">{t('Personne visée')}</th>
                      <th scope="col">{t('Signalé par')}</th>
                      <th scope="col">{t('Statut')}</th>
                      <th scope="col">{t('Reçu le')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {d.lignes.map((s) => (
                      <tr key={s.id}>
                        <td className="principal" data-label={t('Signalement')}>
                          <Link className="lien-ligne" href={`/admin/moderation/${s.id}`}>
                            {libelleMotif(o, s.motif)}
                          </Link>
                          <div className="tertiaire">
                            {libelleCible(o, s.cible_type)}
                            {s.cible ? ` · ${s.cible}` : ''}
                            {s.meme_cible > 1 ? ` · ${t('{n} signalements sur cet élément', { n: s.meme_cible })}` : ''}
                          </div>
                        </td>
                        <td data-label={t('Gravité')}>
                          <span className={`statut gravite-${s.gravite}`}>{libelleGravite(o, s.gravite)}</span>
                        </td>
                        <td data-label={t('Personne visée')}>
                          {s.cible_profil ?? '—'} {s.cible_profil_statut && s.cible_profil_statut !== 'actif' ? <StatutCompte statut={s.cible_profil_statut} /> : null}
                        </td>
                        <td data-label={t('Signalé par')}>{s.auteur ?? t('Compte supprimé')}</td>
                        <td data-label={t('Statut')}>
                          <span className={`statut sig-${s.statut}`}>{libelleStatutSignalement(o, s.statut)}</span>
                        </td>
                        <td data-label={t('Reçu le')}>{o.dateHeure(s.cree_le)}</td>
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
      <Tentatives />
    </Garde>
  );
}

type Tentative = { profil_id: string | null; nom: string; role: string | null; nombre: number; conversations: number; derniere: string };

/**
 * Coordonnées masquées (09/10/2026) : le serveur retire numéros, e-mails et réseaux
 * sociaux des conversations tant qu'aucune réservation n'est confirmée, et note
 * chaque masquage (sans le texte). Beaucoup de tentatives d'une même personne
 * signalent un contournement de la plateforme.
 */
function Tentatives() {
  const o = useOutils();
  const { t } = o;
  const lecture = useLecture<{ total: number; personnes: Tentative[] }>('admin_coordonnees_masquees', { jours: 30 });
  return (
    <section className="pile" aria-labelledby="titre-tentatives" style={{ marginTop: 32 }}>
      <h2 id="titre-tentatives">{t('Coordonnées masquées')}</h2>
      <p className="secondaire">
        {t('Numéros, e-mails et réseaux sociaux retirés des conversations avant toute réservation confirmée, sur 30 jours. Le texte n’est pas gardé.')}
      </p>
      <Charge {...lecture}>
        {(d) =>
          d.personnes.length === 0 ? (
            <Vide titre={t('Aucune tentative sur la période.')} />
          ) : (
            <div className="tableau-conteneur">
              <table className="tableau">
                <thead>
                  <tr>
                    <th scope="col">{t('Personne')}</th>
                    <th scope="col">{t('Masquages')}</th>
                    <th scope="col">{t('Conversations')}</th>
                    <th scope="col">{t('Dernier')}</th>
                  </tr>
                </thead>
                <tbody>
                  {d.personnes.map((x) => (
                    <tr key={x.profil_id ?? 'inconnu'}>
                      <td className="principal" data-label={t('Personne')}>
                        {x.profil_id ? <Link href={`/admin/utilisateurs/${x.profil_id}`}>{x.nom || t('Sans nom')}</Link> : t('Compte supprimé')}
                        {x.role ? <div className="tertiaire">{libelleRoleMarche(o, x.role)}</div> : null}
                      </td>
                      <td data-label={t('Masquages')}>{nombre(o, x.nombre)}</td>
                      <td data-label={t('Conversations')}>{nombre(o, x.conversations)}</td>
                      <td data-label={t('Dernier')}>{o.dateHeure(x.derniere)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        }
      </Charge>
    </section>
  );
}
