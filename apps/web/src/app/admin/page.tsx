'use client';
import Link from 'next/link';
import { useOutils } from '@/components/Langue';
import { useLecture } from './_lib/rpc';
import { useFiltres } from './_lib/url';
import { nombre, pourcent } from './_lib/libelles';
import { Charge, Garde } from './_composants/Etats';
import { Barres, Repartition } from './_composants/Graphiques';

type Tableau = {
  periode: { du: string; au: string; granularite: 'jour' | 'semaine' };
  utilisateurs: { total: number; nouveaux: number; clients: number; prestataires: number; sanctionnes: number };
  prestataires: { actifs: number; en_attente: number; verifies_periode: number };
  reservations: {
    total: number; en_attente: number; confirmee: number; refusee: number; annulee: number; terminee: number;
    acomptes_payes: number; aujourdhui: number; a_venir: number; sans_reponse: number;
  };
  volume_declare: number;
  avis: { nombre: number; moyenne: number | null };
  taux: { annulation: number | null; confirmation: number | null; refus: number | null };
  series: { jour: string; reservations: number; inscriptions: number; prestataires_verifies: number; volume: number }[];
  categories: { famille: string; nombre: number }[];
  regions: { region: string; prestataires: number }[];
};

type Action = { cle: string; gravite: 'faible' | 'moyenne' | 'haute'; nombre: number; plus_ancien: string | null };

const PERIODES = ['jour', '7j', '30j', '3m', '12m'] as const;

function bornes(periode: string, du: string, au: string): { du: string; au: string } {
  const iso = (d: Date) => d.toISOString().slice(0, 10);
  const aujourdhui = new Date();
  if (du && au) return { du, au };
  const debut = new Date(aujourdhui);
  switch (periode) {
    case 'jour':
      break;
    case '7j':
      debut.setDate(debut.getDate() - 6);
      break;
    case '3m':
      debut.setMonth(debut.getMonth() - 3);
      break;
    case '12m':
      debut.setFullYear(debut.getFullYear() - 1);
      break;
    default:
      debut.setDate(debut.getDate() - 29);
  }
  return { du: iso(debut), au: iso(aujourdhui) };
}

function Indicateur({ nom, valeur, definition, href }: { nom: string; valeur: string; definition?: string; href?: string }) {
  const contenu = (
    <>
      <span className="valeur">{valeur}</span>
      <span className="nom">{nom}</span>
      {definition ? <span className="definition">{definition}</span> : null}
    </>
  );
  return href ? (
    <Link className="indicateur" href={href}>
      {contenu}
    </Link>
  ) : (
    <div className="indicateur">{contenu}</div>
  );
}

function ActionsRequises() {
  const o = useOutils();
  const { t } = o;
  const lecture = useLecture<Action[]>('admin_actions_requises', {});
  const libelles: Record<string, { titre: string; href: string }> = {
    dossiers_a_examiner: { titre: t('Dossiers de prestataires à examiner'), href: '/admin/prestataires?verification=soumise&tri=soumission' },
    demandes_sans_reponse: { titre: t('Demandes sans réponse depuis 48 h'), href: '/admin/reservations?statut=en_attente&sans_reponse=1' },
    comptes_sanctionnes: { titre: t('Comptes suspendus ou bloqués'), href: '/admin/utilisateurs?statut=sanctionne' },
    signalements_urgents: { titre: t('Signalements graves à traiter'), href: '/admin/moderation?gravite=haute' },
    signalements: { titre: t('Signalements à traiter'), href: '/admin/moderation' },
    push_en_erreur: { titre: t('Notifications push en erreur (24 h)'), href: '/admin/notifications?onglet=push&statut=erreur' },
    litiges: { titre: t('Litiges à traiter'), href: '/admin/litiges' },
    demandes_donnees: { titre: t('Demandes sur les données personnelles'), href: '/admin/donnees' },
  };
  return (
    <section className="pile" aria-labelledby="actions-requises">
      <h2 id="actions-requises">{t('Actions requises')}</h2>
      <Charge {...lecture} lignes={3}>
        {(actions) => {
          const aTraiter = actions.filter((a) => a.nombre > 0 && libelles[a.cle]);
          if (aTraiter.length === 0) return <p className="secondaire">{t('Rien n’attend votre intervention.')}</p>;
          return (
            <div className="actions-requises">
              {aTraiter.map((a) => (
                <Link key={a.cle} className={`action-requise ${a.gravite}`} href={libelles[a.cle].href}>
                  <span className="nombre">{nombre(o, a.nombre)}</span>
                  <span className="pile" style={{ gap: 0 }}>
                    <strong>{libelles[a.cle].titre}</strong>
                    {a.plus_ancien ? (
                      <span className="tertiaire">{t('Depuis le {date}', { date: o.dateHeure(a.plus_ancien) })}</span>
                    ) : null}
                  </span>
                </Link>
              ))}
            </div>
          );
        }}
      </Charge>
    </section>
  );
}

/** Signalements et avis masqués (lot 2), si le rôle y a accès. */
function IndicateursContenu({ du, au }: { du: string; au: string }) {
  const o = useOutils();
  const { t } = o;
  const lecture = useLecture<{
    signalements_ouverts: number; signalements_periode: number; avis_masques: number;
    litiges_ouverts: number; litiges_periode: number; remboursements_proposes: number;
  }>('admin_indicateurs_contenu', { du, au });
  if (!lecture.donnees) return null;
  const d = lecture.donnees;
  return (
    <div className="indicateurs">
      <Indicateur nom={t('Signalements à traiter')} valeur={nombre(o, d.signalements_ouverts)}
        definition={t('{n} reçus sur la période', { n: nombre(o, d.signalements_periode) })} href="/admin/moderation" />
      <Indicateur nom={t('Avis masqués')} valeur={nombre(o, d.avis_masques)} definition={t('Depuis le début')} href="/admin/avis?statut=masque" />
      <Indicateur nom={t('Litiges ouverts')} valeur={nombre(o, d.litiges_ouverts)}
        definition={t('{n} ouverts sur la période', { n: nombre(o, d.litiges_periode) })} href="/admin/litiges" />
      <Indicateur nom={t('Remboursements proposés')} valeur={o.fcfa(d.remboursements_proposes)}
        definition={t('Décisions de litige de la période — déclaratif, rien n’est payé par la plateforme')} href="/admin/litiges?statut=resolu" />
    </div>
  );
}

export default function TableauDeBord() {
  const o = useOutils();
  const { t } = o;
  const { valeurs, changer } = useFiltres(['periode', 'du', 'au'] as const);
  const periode = valeurs.periode || '30j';
  const b = bornes(periode, valeurs.du, valeurs.au);
  const lecture = useLecture<Tableau>('admin_tableau_de_bord', b);
  const libellesPeriode: Record<string, string> = {
    jour: t('Aujourd’hui'),
    '7j': t('7 jours'),
    '30j': t('30 jours'),
    '3m': t('3 mois'),
    '12m': t('12 mois'),
  };

  return (
    <Garde permission="dashboard.read">
      <div className="entete-page">
        <div className="pile">
          <h1>{t('Tableau de bord')}</h1>
          <p className="secondaire">{t('Données réelles de la plateforme, calculées par la base au moment de l’affichage.')}</p>
        </div>
      </div>

      <div className="filtres" role="group" aria-label={t('Période')}>
        <div className="periodes">
          {PERIODES.map((p) => (
            <button
              key={p}
              className="puce"
              aria-pressed={!valeurs.du && periode === p}
              onClick={() => changer({ periode: p, du: null, au: null })}
            >
              {libellesPeriode[p]}
            </button>
          ))}
        </div>
        <label className="champ">
          {t('Du')}
          <input type="date" className="saisie" value={b.du} max={b.au} onChange={(e) => changer({ du: e.target.value, au: b.au })} />
        </label>
        <label className="champ">
          {t('Au')}
          <input type="date" className="saisie" value={b.au} min={b.du} onChange={(e) => changer({ du: b.du, au: e.target.value })} />
        </label>
      </div>

      <ActionsRequises />

      <Charge {...lecture} lignes={8}>
        {(d) => {
          const etiquette = (jour: string) =>
            new Date(`${jour}T12:00:00`).toLocaleDateString(o.locale, { day: 'numeric', month: 'short' });
          return (
            <>
              <section className="pile" aria-labelledby="indicateurs">
                <h2 id="indicateurs">{t('Indicateurs')}</h2>
                <div className="indicateurs">
                  <Indicateur nom={t('Utilisateurs')} valeur={nombre(o, d.utilisateurs.total)}
                    definition={t('{n} nouveaux sur la période', { n: nombre(o, d.utilisateurs.nouveaux) })} href="/admin/utilisateurs" />
                  <Indicateur nom={t('Prestataires actifs')} valeur={nombre(o, d.prestataires.actifs)}
                    definition={t('Vérifiés et non suspendus')} href="/admin/prestataires?verification=verifie" />
                  <Indicateur nom={t('Dossiers à examiner')} valeur={nombre(o, d.prestataires.en_attente)}
                    href="/admin/prestataires?verification=soumise&tri=soumission" />
                  <Indicateur nom={t('Réservations')} valeur={nombre(o, d.reservations.total)}
                    definition={t('Demandes créées sur la période')} href="/admin/reservations" />
                  <Indicateur nom={t('Aujourd’hui')} valeur={nombre(o, d.reservations.aujourdhui)}
                    definition={t('Prestations prévues ce jour, en attente ou confirmées')} />
                  <Indicateur nom={t('À venir')} valeur={nombre(o, d.reservations.a_venir)}
                    definition={t('Confirmées, date non passée')} href="/admin/reservations?statut=confirmee" />
                  <Indicateur nom={t('Terminées')} valeur={nombre(o, d.reservations.terminee)} definition={t('Parmi les demandes de la période')} />
                  <Indicateur nom={t('Annulées')} valeur={nombre(o, d.reservations.annulee)}
                    definition={t('Taux : {taux}', { taux: pourcent(o, d.taux.annulation) })} />
                  <Indicateur nom={t('Taux de confirmation')} valeur={pourcent(o, d.taux.confirmation)}
                    definition={t('Demandes confirmées ou terminées / demandes de la période')} />
                  <Indicateur nom={t('Volume déclaré')} valeur={o.fcfa(d.volume_declare)}
                    definition={t('Prix convenus des prestations terminées — aucun paiement encaissé par la plateforme')} />
                  <Indicateur nom={t('Avis')} valeur={nombre(o, d.avis.nombre)}
                    definition={d.avis.moyenne !== null ? t('Note moyenne {note}/5', { note: d.avis.moyenne }) : t('Aucun avis sur la période')} />
                  <Indicateur nom={t('Comptes sanctionnés')} valeur={nombre(o, d.utilisateurs.sanctionnes)}
                    href="/admin/utilisateurs?statut=sanctionne" />
                </div>
                <IndicateursContenu du={d.periode.du} au={d.periode.au} />
                <div className="indicateurs">
                  {[t('Commissions')].map((nom) => (
                    <div key={nom} className="indicateur indisponible">
                      <span className="valeur">{t('Pas encore disponible')}</span>
                      <span className="nom">{nom}</span>
                    </div>
                  ))}
                </div>
                <p className="note-source">
                  {t('Source : base de données de la plateforme · période du {du} au {au} · montants déclaratifs, les paiements ne sont pas encore intégrés', {
                    du: o.dateCourte(d.periode.du),
                    au: o.dateCourte(d.periode.au),
                  })}
                </p>
              </section>

              <section className="pile" aria-labelledby="evolutions">
                <h2 id="evolutions">{t('Évolution')}</h2>
                <p className="note-source">{d.periode.granularite === 'jour' ? t('Par jour') : t('Par semaine')}</p>
                <div className="graphiques">
                  <Barres titre={t('Réservations créées')} points={d.series.map((s) => ({ etiquette: etiquette(s.jour), valeur: s.reservations }))} />
                  <Barres titre={t('Inscriptions')} points={d.series.map((s) => ({ etiquette: etiquette(s.jour), valeur: s.inscriptions }))} />
                  <Barres titre={t('Prestataires vérifiés')} points={d.series.map((s) => ({ etiquette: etiquette(s.jour), valeur: s.prestataires_verifies }))} />
                  <Barres titre={t('Volume déclaré (FCFA)')} format={o.fcfa} points={d.series.map((s) => ({ etiquette: etiquette(s.jour), valeur: s.volume }))} />
                </div>
              </section>

              <section className="pile" aria-labelledby="repartitions">
                <h2 id="repartitions">{t('Répartition')}</h2>
                <div className="graphiques">
                  <Repartition titre={t('Réservations par famille de métiers (période)')}
                    points={d.categories.map((c) => ({ etiquette: o.catalogue(c.famille), valeur: c.nombre }))} />
                  <Repartition titre={t('Prestataires actifs par région')}
                    points={d.regions.map((r) => ({ etiquette: r.region, valeur: r.prestataires }))} />
                </div>
              </section>
            </>
          );
        }}
      </Charge>
    </Garde>
  );
}
