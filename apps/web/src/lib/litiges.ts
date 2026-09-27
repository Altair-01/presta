import type { Outils } from './outils';

export { MOTIFS_LITIGE } from '@presta/schemas';

export function libelleMotifLitige(o: Outils, motif: string): string {
  const { t } = o;
  return (
    {
      prestation_non_realisee: t('Prestation non réalisée'),
      qualite: t('Qualité insuffisante'),
      retard: t('Retard important'),
      annulation: t('Annulation abusive'),
      paiement: t('Problème de paiement'),
      comportement: t('Comportement inapproprié'),
      autre: t('Autre'),
    }[motif] ?? motif
  );
}

export function libelleStatutLitige(o: Outils, statut: string): string {
  const { t } = o;
  return (
    {
      ouvert: t('Ouvert'),
      en_examen: t('En examen'),
      attente_infos: t('Informations demandées'),
      resolu: t('Résolu'),
      rejete: t('Rejeté'),
      clos: t('Clos'),
    }[statut] ?? statut
  );
}
