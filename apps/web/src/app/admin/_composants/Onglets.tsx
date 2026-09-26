'use client';
import { useOutils } from '@/components/Langue';

/** Onglets gardés dans l'adresse (?onglet=…), navigables au clavier. */
export function Onglets({ onglets, actif, choisir }: { onglets: { cle: string; libelle: string }[]; actif: string; choisir: (cle: string) => void }) {
  const { t } = useOutils();
  function clavier(e: React.KeyboardEvent, i: number) {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const suivant = onglets[(i + (e.key === 'ArrowRight' ? 1 : onglets.length - 1)) % onglets.length];
    choisir(suivant.cle);
    document.getElementById(`onglet-${suivant.cle}`)?.focus();
  }
  return (
    <div className="onglets" role="tablist" aria-label={t('Sections')}>
      {onglets.map((o, i) => (
        <button
          key={o.cle}
          id={`onglet-${o.cle}`}
          role="tab"
          type="button"
          aria-selected={o.cle === actif}
          tabIndex={o.cle === actif ? 0 : -1}
          onClick={() => choisir(o.cle)}
          onKeyDown={(e) => clavier(e, i)}
        >
          {o.libelle}
        </button>
      ))}
    </div>
  );
}
