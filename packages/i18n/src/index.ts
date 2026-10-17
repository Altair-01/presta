/**
 * Langues de Presta Konnect, partagées par l'application et le web.
 *
 * Le français est la langue source : le texte français sert de clé, et le
 * dictionnaire anglais lui répond. Le code reste lisible tel qu'il s'affiche,
 * et un texte sans traduction retombe sur le français plutôt que sur une clé
 * technique. `pnpm --filter @presta/i18n verifier` liste les oublis.
 *
 * Point d'entrée complet : le noyau (`noyau.ts`) et le dictionnaire anglais de l'interface.
 */
import { en } from './en';
import { ajouterDictionnaire } from './noyau';

ajouterDictionnaire('en', en);

export * from './noyau';
export { en };
