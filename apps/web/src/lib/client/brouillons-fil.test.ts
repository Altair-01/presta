import { afterEach, describe, expect, it } from 'vitest';
import { apresEnvoiBrouillon, ecrireBrouillon, lireBrouillon, viderBrouillons } from './brouillons-fil';
afterEach(viderBrouillons);
describe('brouillons web isolés et fins d’envoi', () => {
  it('conserve un brouillon entre deux visites sans le partager avec un autre compte ou fil', () => {
    ecrireBrouillon('A', 'fil', 'Texte privé');
    expect(lireBrouillon('A', 'fil')).toBe('Texte privé');
    expect(lireBrouillon('B', 'fil')).toBe(''); expect(lireBrouillon('A', 'autre')).toBe('');
  });
  it('retire seulement le texte envoyé et conserve la suite, même après un détour', () => {
    ecrireBrouillon('A', 'fil', 'Bonjour');
    const finir = apresEnvoiBrouillon('A', 'fil', 'Bonjour');
    ecrireBrouillon('A', 'fil', 'Bonjour\nsuite'); ecrireBrouillon('A', 'autre', 'Autre'); finir();
    expect(lireBrouillon('A', 'fil')).toBe('\nsuite'); expect(lireBrouillon('A', 'autre')).toBe('Autre');
  });
  it('ne tronque pas un texte remplacé pendant l’envoi', () => {
    const finir = apresEnvoiBrouillon('A', 'fil', 'Bonjour');
    ecrireBrouillon('A', 'fil', 'Nouveau texte'); finir(); expect(lireBrouillon('A', 'fil')).toBe('Nouveau texte');
  });
  it('une réponse antérieure à la déconnexion ne restaure ni ne modifie le brouillon après reconnexion', () => {
    ecrireBrouillon('A', 'fil', 'Bonjour'); const finir = apresEnvoiBrouillon('A', 'fil', 'Bonjour');
    ecrireBrouillon('A', 'fil', 'Bonjour suite'); viderBrouillons(); finir(); expect(lireBrouillon('A', 'fil')).toBe('');
    ecrireBrouillon('A', 'fil', 'Bonjour nouveau'); finir(); expect(lireBrouillon('A', 'fil')).toBe('Bonjour nouveau');
  });
});
