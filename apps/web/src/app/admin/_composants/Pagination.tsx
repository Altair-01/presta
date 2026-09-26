'use client';
import { useOutils } from '@/components/Langue';
import { nombre } from '../_lib/libelles';

export function Pagination({ page, taille, total, aller }: { page: number; taille: number; total: number; aller: (page: number) => void }) {
  const o = useOutils();
  const { t } = o;
  const pages = Math.max(1, Math.ceil(total / taille));
  if (total === 0) return null;
  const debut = (page - 1) * taille + 1;
  const fin = Math.min(total, page * taille);
  return (
    <nav className="pagination" aria-label={t('Pagination')}>
      <span className="tertiaire chiffres">
        {t('{debut}–{fin} sur {total}', { debut: nombre(o, debut), fin: nombre(o, fin), total: nombre(o, total) })}
      </span>
      <span className="ligne">
        <button className="bouton vide petit" disabled={page <= 1} onClick={() => aller(page - 1)}>
          {t('Précédent')}
        </button>
        <span className="chiffres petit" aria-current="page">
          {t('Page {page} / {pages}', { page, pages })}
        </span>
        <button className="bouton vide petit" disabled={page >= pages} onClick={() => aller(page + 1)}>
          {t('Suivant')}
        </button>
      </span>
    </nav>
  );
}
