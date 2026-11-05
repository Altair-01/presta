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
  // L'étape du repli appartient à la photo qu'elle concerne : une nouvelle adresse repart de sa
  // vignette, même sur la même instance, et l'échec d'une ancienne ne la condamne pas (R28-1).
  const [etat, setEtat] = useState<{ photo: string | null; etape: Etape }>({ photo, etape: 'vignette' });
  const etape: Etape = etat.photo === photo ? etat.etape : 'vignette';
  const src = !photo || etape === 'perdue' ? null : etape === 'original' ? photo : vignette(photo);
  const ref = useRef<HTMLImageElement>(null);
  /** Vignette refusée → l'original ; original refusé aussi → plus rien (la carte prend son repli). */
  const repli = (echouee?: string | null) => {
    if (!photo || !src) return;
    if (echouee && echouee !== src) return; // erreur d'une adresse qui n'est plus affichée
    setEtat({ photo, etape: src !== photo ? 'original' : 'perdue' });
  };
  useEffect(() => {
    const el = ref.current;
    if (el && el.complete && el.naturalWidth === 0) repli(el.getAttribute('src'));
  });
  return { src, ref, onError: (e?: { currentTarget: HTMLImageElement }) => repli(e?.currentTarget.getAttribute('src')) };
}

type Etape = 'vignette' | 'original' | 'perdue';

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
