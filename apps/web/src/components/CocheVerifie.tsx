/**
 * La coche du badge « vérifié », dessinée (le caractère « ✓ » changeait de forme selon la police
 * du téléphone). Son trait a une longueur ramenée à 1 : la feuille de style la fait se tracer à
 * l'arrivée sur une fiche, et au survol d'une carte. Décorative : le mot « Vérifié » la suit.
 */
export function CocheVerifie() {
  return (
    <svg className="coche-verifie" viewBox="0 0 12 12" aria-hidden="true" focusable="false">
      <path d="M2.2 6.4 4.8 9l5-5.6" pathLength={1} />
    </svg>
  );
}
