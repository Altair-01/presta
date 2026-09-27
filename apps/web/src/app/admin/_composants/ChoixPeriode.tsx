'use client';
import { useOutils } from '@/components/Langue';
import { PERIODES } from '../_lib/periode';

/** Période : raccourcis et dates personnalisées, gardés dans l'adresse. */
export function ChoixPeriode({
  periode,
  du,
  au,
  personnalisee,
  changer,
}: {
  periode: string;
  du: string;
  au: string;
  personnalisee: boolean;
  changer: (m: { periode?: string | null; du?: string | null; au?: string | null }) => void;
}) {
  const { t } = useOutils();
  const libelles: Record<string, string> = { jour: t('Aujourd’hui'), '7j': t('7 jours'), '30j': t('30 jours'), '3m': t('3 mois'), '12m': t('12 mois') };
  return (
    <div className="filtres" role="group" aria-label={t('Période')}>
      <div className="periodes">
        {PERIODES.map((p) => (
          <button key={p} className="puce" aria-pressed={!personnalisee && periode === p} onClick={() => changer({ periode: p, du: null, au: null })}>
            {libelles[p]}
          </button>
        ))}
      </div>
      <label className="champ">
        {t('Du')}
        <input type="date" className="saisie" value={du} max={au} onChange={(e) => changer({ du: e.target.value, au })} />
      </label>
      <label className="champ">
        {t('Au')}
        <input type="date" className="saisie" value={au} min={du} onChange={(e) => changer({ du, au: e.target.value })} />
      </label>
    </div>
  );
}
