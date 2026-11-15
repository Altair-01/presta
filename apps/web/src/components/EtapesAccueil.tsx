import type { ReactNode } from 'react';
import s from './etapes-accueil.module.css';

const ETOILE = 'M12 3.5 13.9 8l4.6.4-3.5 3.1 1 4.5-4-2.4-4 2.4 1-4.5L5.5 8.4 10.1 8z';

/** Chercher : la barre de recherche, puis deux fiches vérifiées. */
const CHERCHER = (
  <>
    <defs>
      <linearGradient id="ea-orange" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#FF9F43" />
        <stop offset="1" stopColor="#FF6B3D" />
      </linearGradient>
      <linearGradient id="ea-soleil" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#FFCA57" />
        <stop offset="1" stopColor="#FFA348" />
      </linearGradient>
    </defs>
    <rect x="30" y="18" width="140" height="34" rx="17" className={s.carte} />
    <circle className={s.trace} cx="50" cy="34" r="6" pathLength={1} />
    <path className={s.trace} d="M54.5 38.5 59 43" pathLength={1} />
    <rect x="68" y="30" width="62" height="8" rx="4" className={s.encre} />
    {[0, 1].map((i) => (
      <g key={i} transform={`translate(0 ${i * 34})`}>
        <g className={s.pose}>
          <rect x="30" y="64" width="140" height="28" rx="11" className={s.carte} />
          <circle cx="47" cy="78" r="8" fill="url(#ea-orange)" opacity={i ? 0.55 : 1} />
          <rect x="63" y="74.5" width={i ? 46 : 58} height="7" rx="3.5" className={i ? s.encrePale : s.encre} />
          <circle cx="153" cy="78" r="7" fill="url(#ea-soleil)" />
          <path className={s.coche} d="M149.8 78l2.3 2.3 4.2-4.6" pathLength={1} />
        </g>
      </g>
    ))}
  </>
);

/** Demander une date : un calendrier, le jour choisi se coche. */
const RESERVER = (
  <>
    <rect x="48" y="14" width="104" height="112" rx="16" className={s.carte} />
    <rect x="62" y="27" width="44" height="8" rx="4" className={s.encre} />
    {[0, 1, 2].flatMap((j) => [0, 1, 2, 3].map((i) => (
      <rect key={`${i}-${j}`} x={62 + i * 20.7} y={48 + j * 23} width="14" height="14" rx="5" className={s.jour} />
    )))}
    <g className={s.pose}>
      <rect x="99.4" y="67" width="22" height="22" rx="8" fill="url(#ea-orange)" />
      <path className={s.coche} d="M105.4 78.2l3.4 3.4 6.4-7" pathLength={1} />
    </g>
  </>
);

/** Donner son avis : une bulle, cinq étoiles. */
const NOTER = (
  <>
    <path d="M52 22h96a16 16 0 0 1 16 16v38a16 16 0 0 1-16 16H84l-18 17 3-17H52a16 16 0 0 1-16-16V38a16 16 0 0 1 16-16Z" className={s.carte} />
    {[0, 1, 2, 3, 4].map((i) => (
      <g key={i} transform={`translate(${45 + i * 22} 33)`}>
        <path className={`${s.etoile} ${s.pose}`} d={ETOILE} />
      </g>
    ))}
    <rect x="52" y="68" width="76" height="7" rx="3.5" className={s.encrePale} />
  </>
);

/**
 * « Comment ça marche », en trois étapes illustrées (accueil du visiteur). Le texte est toujours
 * là ; seuls les dessins s'animent, en entrant dans l'écran au défilement (CSS seul, là où le
 * navigateur sait lier une animation au défilement ; sinon ils sont fixes). Décoratifs.
 */
export function EtapesAccueil({ titre, etapes }: { titre: ReactNode; etapes: readonly { titre: string; texte: string }[] }) {
  const scenes = [CHERCHER, RESERVER, NOTER];
  return (
    <>
      {titre}
      <ol className={s.etapes}>
        {etapes.map((e, i) => (
          <li key={e.titre} className={s.etape}>
            <svg viewBox="0 0 200 140" aria-hidden="true" focusable="false" className={s.scene}>{scenes[i]}</svg>
            <div className={s.texte}>
              <h3><span className={s.numero} aria-hidden="true">{i + 1}</span>{e.titre}</h3>
              <p>{e.texte}</p>
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}
