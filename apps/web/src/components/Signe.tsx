/**
 * Le signe du logo (charte « Orange », comme l'application) : un « P » en trois formes sur une
 * grille de 32 — le fût orange profond, la panse orange, un soleil jaune là où ils se croisent.
 * Les dégradés portent des identifiants fixes : deux signes sur une page ont les mêmes, et
 * leurs définitions sont identiques.
 */
export function Signe() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <defs>
        <linearGradient id="pk-fut" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FF7A3D" />
          <stop offset="1" stopColor="#F04E2A" />
        </linearGradient>
        <linearGradient id="pk-panse" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FF9F43" />
          <stop offset="1" stopColor="#FF6B3D" />
        </linearGradient>
        <linearGradient id="pk-soleil" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#FFCA57" />
          <stop offset="1" stopColor="#FFA348" />
        </linearGradient>
        <clipPath id="pk-p">
          <rect x="6" y="4" width="9" height="24" rx="4.5" />
          <rect x="6" y="4" width="20" height="16" rx="8" />
        </clipPath>
      </defs>
      <rect x="6" y="4" width="9" height="24" rx="4.5" fill="url(#pk-fut)" />
      <rect x="6" y="4" width="20" height="16" rx="8" fill="url(#pk-panse)" />
      {/* La découpe est sur le groupe : le soleil peut bouger (chargement) sans l'emporter. */}
      <g clipPath="url(#pk-p)">
        <circle cx="11.5" cy="10.5" r="7" fill="url(#pk-soleil)" />
      </g>
    </svg>
  );
}
