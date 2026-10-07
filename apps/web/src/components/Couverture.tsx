'use client';
import { useState } from 'react';
import { vignette } from '@/lib/vignettes';

/**
 * Couverture d'une carte : la vignette (ANO-035), entière sur un fond flou
 * tiré d'elle-même ; l'original si la vignette manque.
 */
export function Couverture({ photo, children }: { photo: string | null; children?: React.ReactNode }) {
  const [original, setOriginal] = useState(false);
  const image = photo ? (original ? photo : vignette(photo)) : null;
  return (
    <div className="couverture" style={image ? ({ '--photo': `url(${image})` } as React.CSSProperties) : undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {image ? <img src={image} alt="" loading="lazy" onError={() => image !== photo && setOriginal(true)} /> : null}
      {children}
    </div>
  );
}
