'use client';
import { useEffect, useState } from 'react';
import { Analytics } from '@vercel/analytics/next';
import { SpeedInsights } from '@vercel/speed-insights/next';
import { reduireEnvoi } from '@/lib/mesure';

/** Refus de suivi exprimé par le navigateur : Global Privacy Control, ou « Ne pas me pister ». */
function suiviRefuse(): boolean {
  const n = navigator as Navigator & { globalPrivacyControl?: boolean };
  return n.globalPrivacyControl === true || n.doNotTrack === '1';
}

/**
 * Mesure d'audience (pages vues) et de performance (temps de chargement,
 * réactivité) du site en ligne, par Vercel. Ni cookie ni stockage sur
 * l'appareil ; adresses réduites à leur modèle (lib/mesure.ts). Les scripts
 * viennent du site lui-même (/_vercel/…) : la politique de sécurité n'admet
 * aucune origine de plus. Rien n'est chargé si le navigateur refuse le suivi.
 */
export function Mesure() {
  const [active, setActive] = useState(false);
  useEffect(() => setActive(!suiviRefuse()), []);
  if (!active) return null;
  return (
    <>
      <Analytics beforeSend={reduireEnvoi} />
      <SpeedInsights beforeSend={reduireEnvoi} />
    </>
  );
}
