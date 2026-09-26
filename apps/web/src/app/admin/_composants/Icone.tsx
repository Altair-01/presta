/** Icônes de la navigation d'administration : traits simples, 24 × 24. */
const TRACES: Record<string, string> = {
  tableau: 'M4 13h6V4H4zM14 20h6v-9h-6zM4 20h6v-3H4zM14 7h6V4h-6z',
  calendrier: 'M5 5h14v15H5zM5 10h14M9 3v4M15 3v4',
  portefeuille: 'M4 7h15v12H4zM4 7l11-3v3M15 13h4',
  personnes: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20c0-3.3 2.7-6 6-6s6 2.7 6 6M16 5a3 3 0 0 1 0 6M21 20c0-2.6-1.7-4.8-4-5.6',
  mallette: 'M4 8h16v11H4zM9 8V5h6v3M4 13h16',
  bouclier: 'M12 3l7 3v5c0 4.4-3 8.4-7 10-4-1.6-7-5.6-7-10V6z',
  liste: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  menu: 'M4 7h16M4 12h16M4 17h16',
  fermer: 'M6 6l12 12M18 6L6 18',
  loupe: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4',
  retour: 'M15 18l-6-6 6-6',
};

export function Icone({ nom, taille = 20 }: { nom: keyof typeof TRACES | string; taille?: number }) {
  return (
    <svg width={taille} height={taille} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d={TRACES[nom] ?? ''} />
    </svg>
  );
}
