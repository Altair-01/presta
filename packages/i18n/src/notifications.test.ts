import { describe, expect, it } from 'vitest';
import { texteNotification } from './notifications';

const bilingue = {
  titre: 'New request',
  corps: 'Awa · Tue 24 Nov. You have 48 h to reply.',
  textes: {
    fr: { titre: 'Nouvelle demande', corps: 'Awa · mar. 24 nov. Vous avez 48 h pour répondre.' },
    en: { titre: 'New request', corps: 'Awa · Tue 24 Nov. You have 48 h to reply.' },
  },
};

describe('texteNotification', () => {
  it('affiche le texte de la langue de l’écran, pas celui de l’envoi', () => {
    expect(texteNotification('fr', bilingue)).toEqual(bilingue.textes.fr);
    expect(texteNotification('en', bilingue)).toEqual(bilingue.textes.en);
  });

  it('ancienne notification : titre traduit dans les deux sens, corps inchangé', () => {
    expect(texteNotification('fr', { titre: 'Booking confirmed', corps: 'Atelier confirmed.' })).toEqual({
      titre: 'Réservation confirmée',
      corps: 'Atelier confirmed.',
    });
    expect(texteNotification('en', { titre: "C'est demain", corps: 'Coiffure avec Awa.' })).toEqual({
      titre: "It's tomorrow",
      corps: 'Coiffure avec Awa.',
    });
  });

  it('langue notée seule par le serveur : l’autre retombe sur le texte reçu', () => {
    const n = { titre: 'Phone number saved', corps: 'Saved.', textes: { en: { titre: 'Phone number saved', corps: 'Saved.' } } };
    expect(texteNotification('fr', n)).toEqual({ titre: 'Numéro de téléphone enregistré', corps: 'Saved.' });
  });

  it('titre inconnu ou textes mal formés : le texte reçu, sans planter', () => {
    expect(texteNotification('en', { titre: 'Titre nouveau', corps: 'x', textes: null })).toEqual({ titre: 'Titre nouveau', corps: 'x' });
    expect(texteNotification('fr', { titre: 'T', corps: 'c', textes: { fr: { titre: 3 } } })).toEqual({ titre: 'T', corps: 'c' });
    expect(texteNotification('fr', { titre: 'T', corps: 'c', textes: 'texte' })).toEqual({ titre: 'T', corps: 'c' });
  });
});
