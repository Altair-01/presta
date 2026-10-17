'use client';
import type { Langue } from '@presta/i18n/src/noyau';
import { useChangerLangue } from '@/components/Langue';

export function ChoixLangue({ langues, courante }: { langues: { code: Langue; nom: string }[]; courante: Langue }) {
  const changer = useChangerLangue();
  return (
    <div className="puces">
      {langues.map((l) => (
        <button key={l.code} type="button" className="puce" lang={l.code} aria-pressed={l.code === courante} onClick={() => changer(l.code)}>
          {l.nom}
        </button>
      ))}
    </div>
  );
}
