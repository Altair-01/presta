'use client';
import Link from 'next/link';
import { useT } from './Langue';
import { useActivite } from './ContexteActivite';

export function CompteurActivite({ nombre }: { nombre: number | null }) {
  return nombre !== null && nombre > 0 ? <span className="compteur-activite" aria-hidden="true">{nombre > 99 ? '99+' : nombre}</span> : null;
}

/** Accès permanents ; le compteur Messages existe aussi dans la navigation sur grand écran. */
export function SignauxActivite() {
  const t = useT();
  const { messages, notifications } = useActivite();
  return <>
    <Link href="/messages" className="signal-activite signal-messages" aria-busy={messages === null} aria-label={messages ? t('Messages non lus : {n}', { n: messages }) : t('Messages')}>
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 11.5a8 8 0 0 1-8 8H5l-4 3V11.5a9.5 9.5 0 0 1 19 0Z" /><path d="M6 10h8M6 14h5" /></svg>
      <CompteurActivite nombre={messages} />
    </Link>
    <Link href="/notifications" className="signal-activite" aria-busy={notifications === null} aria-label={notifications ? t('Notifications non lues : {n}', { n: notifications }) : t('Notifications')}>
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" /></svg>
      <CompteurActivite nombre={notifications} />
    </Link>
  </>;
}
