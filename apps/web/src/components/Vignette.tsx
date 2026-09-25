'use client';
import { useUrlSignee } from '@/lib/client/medias';

/** Pièce d'un dossier de vérification : stockage privé, URL signée. */
export function Vignette({ chemin, grande, onRetirer, libelleRetirer }: { chemin: string; grande?: boolean; onRetirer?: () => void; libelleRetirer?: string }) {
  const url = useUrlSignee(chemin, 'verifications');
  return (
    <div style={{ position: 'relative', width: grande ? '100%' : 120, aspectRatio: grande ? '4 / 3' : '1', borderRadius: 12, overflow: 'hidden', background: 'var(--surface-haute)' }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url ? <img src={url} alt="" style={{ width: '100%', height: '100%', objectFit: grande ? 'contain' : 'cover' }} /> : null}
      {onRetirer ? (
        <button type="button" className="bouton discret" aria-label={libelleRetirer} onClick={onRetirer} style={{ position: 'absolute', top: 4, right: 4, background: 'var(--nuit)', minHeight: 28 }}>
          ✕
        </button>
      ) : null}
    </div>
  );
}
