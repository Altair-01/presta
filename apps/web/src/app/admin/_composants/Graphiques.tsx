'use client';
import { useOutils } from '@/components/Langue';

type Point = { etiquette: string; valeur: number };

/**
 * Histogramme en SVG, sans bibliothèque. Le tableau des valeurs suit pour les
 * lecteurs d'écran (et au survol, le titre de chaque barre).
 */
export function Barres({ titre, points, format }: { titre: string; points: Point[]; format?: (v: number) => string }) {
  const { t } = useOutils();
  const f = format ?? ((v: number) => String(v));
  const max = Math.max(1, ...points.map((p) => p.valeur));
  const largeur = 600;
  const hauteur = 160;
  const pas = largeur / Math.max(1, points.length);
  const intervalle = Math.ceil(points.length / 6);
  return (
    <figure className="graphique">
      <figcaption>{titre}</figcaption>
      {points.every((p) => p.valeur === 0) ? (
        <p className="tertiaire">{t('Aucune donnée sur la période.')}</p>
      ) : (
        <svg viewBox={`0 0 ${largeur} ${hauteur + 22}`} role="img" aria-label={titre} preserveAspectRatio="none">
          <line x1="0" y1={hauteur} x2={largeur} y2={hauteur} className="axe" />
          {points.map((p, i) => {
            const h = (p.valeur / max) * (hauteur - 8);
            return (
              <g key={p.etiquette + i}>
                <rect x={i * pas + pas * 0.15} y={hauteur - h} width={pas * 0.7} height={Math.max(h, p.valeur > 0 ? 2 : 0)} rx="2" className="barre">
                  <title>{`${p.etiquette} : ${f(p.valeur)}`}</title>
                </rect>
                {i % intervalle === 0 ? (
                  <text x={i * pas + pas / 2} y={hauteur + 16} textAnchor="middle" className="etiquette">
                    {p.etiquette}
                  </text>
                ) : null}
              </g>
            );
          })}
        </svg>
      )}
      <table className="visuellement-cache">
        <caption>{titre}</caption>
        <tbody>
          {points.map((p, i) => (
            <tr key={i}>
              <th scope="row">{p.etiquette}</th>
              <td>{f(p.valeur)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

/** Répartition en barres horizontales (catégories, régions). */
export function Repartition({ titre, points }: { titre: string; points: Point[] }) {
  const { t } = useOutils();
  const max = Math.max(1, ...points.map((p) => p.valeur));
  return (
    <figure className="graphique">
      <figcaption>{titre}</figcaption>
      {points.length === 0 ? (
        <p className="tertiaire">{t('Aucune donnée sur la période.')}</p>
      ) : (
        <ul className="repartition">
          {points.map((p) => (
            <li key={p.etiquette}>
              <span className="coupe">{p.etiquette}</span>
              <span className="jauge" aria-hidden="true">
                <span style={{ width: `${(p.valeur / max) * 100}%` }} />
              </span>
              <span className="chiffres">{p.valeur}</span>
            </li>
          ))}
        </ul>
      )}
    </figure>
  );
}
