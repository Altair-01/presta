'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { bornesPeriode, type Periode } from '@presta/schemas';
import type { MesStatistiques } from '@presta/types';
import { supabaseNavigateur } from '@/lib/supabase/client';
import { useOutils } from '@/components/Langue';
import { Chargement } from '@/components/Chargement';
import { ErreurChargement } from '@/components/ErreurChargement';

/**
 * Statistiques du prestataire (lot P1-5) : page secondaire, ouverte depuis « Mon activité ».
 * Calculées en base sur ses seules réservations (`mes_statistiques`) ; une valeur absente se dit.
 */
export default function Statistiques() {
  const o = useOutils();
  const { t } = o;
  const [periode, setPeriode] = useState<Periode>('3m');
  const [stats, setStats] = useState<MesStatistiques | null | undefined>(undefined);
  const [echec, setEchec] = useState(false);
  const [essai, setEssai] = useState(0);

  useEffect(() => {
    setStats(undefined);
    setEchec(false);
    supabaseNavigateur()
      .rpc('mes_statistiques', bornesPeriode(periode))
      .then(({ data, error }) => (error ? setEchec(true) : setStats((data ?? null) as unknown as MesStatistiques | null)));
  }, [periode, essai]);

  const periodes: [Periode, string][] = [
    ['30j', t('30 jours')],
    ['3m', t('3 mois')],
    ['12m', t('12 mois')],
  ];
  const nd = t('pas encore de donnée');
  const tuiles: [string, string, string | null][] = stats
    ? [
        [t('Demandes reçues'), String(stats.demandes_recues), null],
        [t('Réservations confirmées'), String(stats.confirmees), stats.refusees ? t('{n} refusée(s)', { n: stats.refusees }) : null],
        [t('Taux d’acceptation'), stats.taux_acceptation === null ? nd : `${stats.taux_acceptation} %`, t('confirmées ÷ (confirmées + refusées)')],
        [
          t('Délai de réponse'),
          stats.delai_reponse_minutes === null ? nd : o.duree(Math.max(1, stats.delai_reponse_minutes)),
          stats.reponses_mesurees ? t('médiane sur {n} réponse(s)', { n: stats.reponses_mesurees }) : null,
        ],
        [t('Prestations terminées'), String(stats.terminees), null],
        [t('Clients récurrents'), String(stats.clients_recurrents), t('au moins deux prestations terminées')],
        [t('Avis reçus'), String(stats.avis), stats.note_moyenne === null ? null : t('note moyenne {note}/5', { note: String(stats.note_moyenne).replace('.', o.langue === 'fr' ? ',' : '.') })],
        [
          t('Montants convenus'),
          stats.montant_convenu_fcfa === null ? nd : o.fcfa(stats.montant_convenu_fcfa),
          stats.sans_prix_convenu ? t('{n} prestation(s) sans prix convenu', { n: stats.sans_prix_convenu }) : null,
        ],
      ]
    : [];

  return (
    <div className="page">
      <Link className="lien petit" href="/reservations">
        ← {t('Mon activité')}
      </Link>
      <h1>{t('Mes statistiques')}</h1>
      <div className="onglets-vue" role="group" aria-label={t('Période')}>
        {periodes.map(([p, libelle]) => (
          <button key={p} type="button" aria-pressed={periode === p} onClick={() => setPeriode(p)}>
            {libelle}
          </button>
        ))}
      </div>
      {echec ? (
        <ErreurChargement onReessayer={() => setEssai((n) => n + 1)} />
      ) : stats === undefined ? (
        <Chargement />
      ) : stats === null ? (
        <p className="secondaire">{t('Les statistiques concernent les prestataires.')}</p>
      ) : (
        <>
          <div className="grille-stats">
            {tuiles.map(([libelle, valeur, detail]) => (
              <div key={libelle} className="carte pile tuile-stat">
                <span className="secondaire petit">{libelle}</span>
                {valeur === nd ? <span className="tertiaire">{valeur}</span> : <strong className="chiffres">{valeur}</strong>}
                {detail ? <span className="tertiaire petit">{detail}</span> : null}
              </div>
            ))}
          </div>
          <p className="tertiaire petit">
            {t('Montants convenus : prix acceptés avec vos clients, pas des sommes encaissées. Aucun paiement ne passe encore par Presta Konnect.')}
          </p>
        </>
      )}
    </div>
  );
}
