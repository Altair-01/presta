'use client';
import { useChangerLangue, useLangue } from './Langue';

/** Bascule entre le français et l'anglais ; chaque langue se nomme dans la sienne. */
export function BoutonLangue() {
  const langue = useLangue();
  const changer = useChangerLangue();
  const autre = langue === 'fr' ? 'en' : 'fr';
  return (
    <button
      type="button"
      className="bouton discret petit"
      lang={autre}
      onClick={() => changer(autre)}
    >
      {autre === 'en' ? 'English' : 'Français'}
    </button>
  );
}
