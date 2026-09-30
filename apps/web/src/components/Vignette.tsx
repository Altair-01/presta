'use client';
import { useState } from 'react';
import { estPdf, useUrlSignee } from '@/lib/client/medias';
import { useOutils } from './Langue';
import { Visionneuse } from './Visionneuse';

/**
 * Pièce d'un dossier de vérification : stockage privé, URL signée. Une photo
 * est montrée entière et s'ouvre en grand ; un PDF s'ouvre dans un nouvel
 * onglet. `grande` : pour l'examen par l'équipe.
 */
export function Vignette({ chemin, grande, onRetirer, libelleRetirer }: { chemin: string; grande?: boolean; onRetirer?: () => void; libelleRetirer?: string }) {
  const { t } = useOutils();
  const url = useUrlSignee(chemin, 'verifications');
  const [enGrand, setEnGrand] = useState(false);
  const cadre = { position: 'relative' as const, borderRadius: 12, overflow: 'hidden', background: 'var(--surface-haute)' };

  return (
    <div style={{ ...cadre, width: grande ? '100%' : 120, height: grande ? undefined : 96, display: 'grid', placeItems: 'center' }}>
      {!url ? null : estPdf(chemin) ? (
        <a className="piece-document" href={url} target="_blank" rel="noreferrer" style={{ background: 'none' }}>
          {grande ? t('Document PDF : ouvrir') : 'PDF'} ↗
        </a>
      ) : (
        <>
          <button type="button" onClick={() => setEnGrand(true)} aria-label={t('Pièce déposée, voir en grand')} style={{ padding: 0, border: 0, background: 'none', cursor: 'zoom-in', display: 'block', width: '100%', height: '100%' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt="" style={{ display: 'block', width: '100%', height: grande ? 'auto' : '100%', maxHeight: grande ? 520 : undefined, objectFit: 'contain' }} />
          </button>
          <Visionneuse photos={[url]} index={enGrand ? 0 : null} onFermer={() => setEnGrand(false)} />
        </>
      )}
      {onRetirer ? (
        <button type="button" className="bouton discret" aria-label={libelleRetirer} onClick={onRetirer} style={{ position: 'absolute', top: 4, right: 4, background: 'var(--nuit)', minHeight: 28 }}>
          ✕
        </button>
      ) : null}
    </div>
  );
}
