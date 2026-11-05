'use client';
import { useEffect, useRef, useState } from 'react';
import { vignette } from '@/lib/vignettes';

/**
 * La vignette d'une photo (ANO-035), l'original si elle manque.
 *
 * L'échec peut survenir avant que React ne s'attache à la page (image du
 * haut, rendue par le serveur, refusée aussitôt) : `onError` ne le voit
 * jamais. Le montage vérifie donc aussi l'image déjà finie mais vide.
 */
export function useVignette(photo: string | null) {
  const [original, setOriginal] = useState(false);
  // L'original aussi refusé : plus rien à montrer, la carte prend son repli.
  const [perdue, setPerdue] = useState(false);
  const src = photo && !perdue ? (original ? photo : vignette(photo)) : null;
  const ref = useRef<HTMLImageElement>(null);
  const repli = () => {
    if (src !== photo) setOriginal(true);
    else setPerdue(true);
  };
  useEffect(() => {
    const el = ref.current;
    if (el && el.complete && el.naturalWidth === 0) repli();
  });
  return { src, ref, onError: repli };
}

/**
 * Couverture d'une carte : la vignette, entière sur un fond flou tiré d'elle-même.
 * Sans photo (ou photo illisible), `repli` (l'icône de la famille) sur le fond pêche,
 * le même qui tient la place pendant le chargement différé : aucune carte blanche.
 */
export function Couverture({ photo, repli, children }: { photo: string | null; repli?: React.ReactNode; children?: React.ReactNode }) {
  const { src, ref, onError } = useVignette(photo);
  return (
    <div className="couverture" style={src ? ({ '--photo': `url(${src})` } as React.CSSProperties) : undefined}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src ? <img ref={ref} src={src} alt="" loading="lazy" onError={onError} /> : repli ? <span className="repli">{repli}</span> : null}
      {children}
    </div>
  );
}
