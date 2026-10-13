import { outilsServeur } from '@/lib/langue-serveur';

/**
 * /messages : sur téléphone, la liste seule (colonne du layout) ; sur grand écran, la liste à
 * gauche et, ici, l'invitation à ouvrir une conversation.
 */
export default async function Messages() {
  const { t } = await outilsServeur();
  return (
    <div className="messagerie-attente">
      <p className="secondaire">{t('Choisissez une conversation pour l’afficher ici.')}</p>
    </div>
  );
}
