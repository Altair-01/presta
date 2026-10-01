'use client';
import { useOutils } from './Langue';

/**
 * Chargement raté : on le dit, avec de quoi réessayer. Une liste vide à la
 * place ferait croire que les données n'existent plus (audit, ANO-002).
 */
export function ErreurChargement({ onReessayer }: { onReessayer: () => void }) {
  const { t } = useOutils();
  return (
    <div className="vide" role="alert">
      <h2>{t('Impossible de charger ces informations.')}</h2>
      <p>{t('Rien n’a été modifié. Vérifiez votre connexion, puis réessayez.')}</p>
      <button className="bouton vide" onClick={onReessayer}>
        {t('Réessayer')}
      </button>
    </div>
  );
}
