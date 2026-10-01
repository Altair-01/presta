import Site from './(site)/layout';
import Introuvable from './(site)/not-found';

/** Adresse qui ne correspond à aucune page : la même page, avec l'en-tête et le pied du site. */
export default function NonTrouve() {
  return (
    <Site>
      <Introuvable />
    </Site>
  );
}
