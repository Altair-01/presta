'use client';
import { useState } from 'react';
import { useOutils } from '@/components/Langue';
import { appeler } from '../_lib/rpc';
import { usePeut } from '../_lib/contexte';
import { messageErreur } from './Elements';

type TypeExport = 'utilisateurs' | 'prestataires' | 'reservations' | 'journal';
const LECTURE: Record<TypeExport, string[]> = {
  utilisateurs: ['users.read'],
  prestataires: ['providers.read'],
  reservations: ['bookings.read', 'payments.read'],
  journal: ['audit.read'],
};

/** Plafond appliqué par admin_exporter. */
const LIMITE = 10_000;

function cellule(v: unknown): string {
  if (v === null || v === undefined) return '';
  const texte = typeof v === 'object' ? JSON.stringify(v) : String(v);
  // Guillemets doublés ; une formule ne doit jamais s'exécuter dans un tableur.
  const sur = /^[=+\-@\t\r]/.test(texte) ? `'${texte}` : texte;
  return /[";\n\r]/.test(sur) ? `"${sur.replace(/"/g, '""')}"` : sur;
}

/**
 * Export CSV (s'ouvre dans Excel), 10 000 lignes au plus. La base vérifie les
 * permissions et inscrit l'export au journal.
 */
export function BoutonExport({ type, du, au }: { type: TypeExport; du?: string | null; au?: string | null }) {
  const o = useOutils();
  const { t } = o;
  const peut = usePeut();
  const [etat, setEtat] = useState<string | null>(null);
  if (!peut('exports.run') || !LECTURE[type].some(peut)) return null;

  async function exporter() {
    setEtat(t('Préparation…'));
    const { data, error } = await appeler<Record<string, unknown>[]>('admin_exporter', { type, du: du || null, au: au || null });
    if (error || !data) return setEtat(messageErreur(o, error));
    const colonnes = data.length ? Object.keys(data[0]) : [];
    const csv = [colonnes.join(';'), ...data.map((l) => colonnes.map((c) => cellule(l[c])).join(';'))].join('\r\n');
    const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
    const lien = document.createElement('a');
    lien.href = url;
    lien.download = `presta-${type}-${new Date().toISOString().slice(0, 10)}.csv`;
    lien.click();
    // Révoquée après coup : certains navigateurs annulent un téléchargement révoqué trop tôt.
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    setEtat(
      data.length >= LIMITE
        ? t('{n} lignes exportées (inscrit au journal). Limite atteinte : réduisez la période pour tout obtenir.', { n: data.length })
        : t('{n} lignes exportées (inscrit au journal).', { n: data.length }),
    );
  }

  return (
    <span className="ligne">
      <button className="bouton vide petit" onClick={exporter}>
        {t('Exporter (CSV)')}
      </button>
      {etat ? (
        <span className="tertiaire petit" role="status">
          {etat}
        </span>
      ) : null}
    </span>
  );
}
