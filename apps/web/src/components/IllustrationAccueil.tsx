import type { CSSProperties } from 'react';
import { PictoFamille } from './PictoFamille';
import s from './illustration-accueil.module.css';

/** Retard d'entrée d'un élément, en millisecondes (lu par la feuille de style). */
const apres = (ms: number) => ({ '--retard': `${ms}ms` }) as CSSProperties;

const ETOILE = 'M12 3.5 13.9 8l4.6.4-3.5 3.1 1 4.5-4-2.4-4 2.4 1-4.5L5.5 8.4 10.1 8z';

/** Les métiers reliés à la fiche : position, famille du pictogramme, trait qui les relie. */
const METIERS = [
  { x: 62, y: 92, famille: 'image', lien: 'M62 92C100 100 110 150 150 170' },
  { x: 392, y: 128, famille: 'beaute', lien: 'M392 128C350 130 340 160 300 180' },
  { x: 70, y: 318, famille: 'maison', lien: 'M70 318C100 300 110 270 150 250' },
] as const;

/**
 * Illustration de l'accueil (charte « Orange ») : une fiche de prestataire reliée à des métiers,
 * le badge « vérifié » qui se pose, un jour « libre ». Elle se compose une fois à l'arrivée
 * (CSS seul, aucun script) ; avec « réduire les animations », un simple fondu. Purement
 * décorative : sans texte, ignorée des lecteurs d'écran.
 */
export function IllustrationAccueil({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 440 400" aria-hidden="true" focusable="false" className={`${s.scene} ${className ?? ''}`}>
      <defs>
        <radialGradient id="ia-halo">
          <stop offset="0" stopColor="#FFB877" stopOpacity="0.5" />
          <stop offset="1" stopColor="#FFB877" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="ia-orange" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FF9F43" />
          <stop offset="1" stopColor="#FF6B3D" />
        </linearGradient>
        <linearGradient id="ia-soleil" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFCA57" />
          <stop offset="1" stopColor="#FFA348" />
        </linearGradient>
      </defs>

      <circle className={s.halo} cx="225" cy="208" r="190" fill="url(#ia-halo)" />

      {METIERS.map((m, i) => (
        <path key={m.famille} className={s.lien} d={m.lien} pathLength={1} style={apres(450 + i * 90)} />
      ))}

      {/* La fiche */}
      <g className={`${s.monte} ${s.ombre}`} style={apres(80)}>
        <rect x="115" y="105" width="210" height="215" rx="24" className={s.carte} />
        <circle cx="165" cy="160" r="26" fill="url(#ia-orange)" />
        <circle cx="165" cy="152" r="8" fill="#fff" />
        <path d="M149 178c2-9 9-13 16-13s14 4 16 13z" fill="#fff" />
        <rect x="203" y="144" width="92" height="12" rx="6" className={s.encre} />
        <rect x="203" y="166" width="64" height="9" rx="4.5" className={s.encrePale} />
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={i} transform={`translate(${136 + i * 23} 194) scale(0.95)`}>
            <path className={s.etoile} d={ETOILE} style={apres(700 + i * 60)} />
          </g>
        ))}
        <path d="M137 238h166" className={s.filet} />
        <rect x="137" y="260" width="166" height="38" rx="19" fill="url(#ia-orange)" />
        <rect x="190" y="275" width="60" height="8" rx="4" className={s.encre} />
      </g>

      {/* Le badge « vérifié » : le soleil se pose, la coche se trace. */}
      <g className={s.pose} style={apres(1100)}>
        <circle cx="316" cy="110" r="23" fill="url(#ia-soleil)" stroke="#fff" strokeWidth="4" />
        <path className={s.coche} d="M306 110l7 7 13-14" pathLength={1} style={apres(1300)} />
      </g>

      {/* Les métiers */}
      {METIERS.map((m, i) => (
        <g key={m.famille} transform={`translate(${m.x} ${m.y})`}>
          <g className={`${s.pose} ${s.ombre} ${s.metier}`} style={apres(650 + i * 90)}>
            <circle r="34" className={s.carte} />
            <PictoFamille famille={m.famille} x={-14} y={-14} width={28} height={28} />
          </g>
        </g>
      ))}

      {/* Un jour « libre » */}
      <g transform="translate(296 306)">
        <g className={`${s.monte} ${s.ombre}`} style={apres(1250)}>
          <rect width="124" height="52" rx="16" className={s.carte} />
          <circle cx="26" cy="26" r="11" className={s.librePale} />
          <circle cx="26" cy="26" r="5" className={s.libre} />
          <rect x="46" y="16" width="58" height="8" rx="4" className={s.encre} />
          <rect x="46" y="30" width="38" height="7" rx="3.5" className={s.encrePale} />
        </g>
      </g>
    </svg>
  );
}
