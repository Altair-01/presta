import { describe, expect, it } from 'vitest';
import { catalogueEn } from '@presta/i18n/src/catalogue-en';
import { slugifier } from '@presta/i18n';
import { aUnJumeau, jsonLd, langueDeLAdresse, lien, resume, slugAnglais, versionDans } from './seo';

describe('adresses par langue', () => {
  it('préfixe /en, sans toucher au français', () => {
    expect(lien('fr', '/services')).toBe('/services');
    expect(lien('en', '/')).toBe('/en');
    expect(lien('en', '/dakar/coiffeuse')).toBe('/en/dakar/coiffeuse');
  });
  it('la langue des pages publiques suit l’adresse ; les espaces privés suivent le visiteur', () => {
    for (const c of ['/', '/services', '/services/photographe', '/aide', '/dakar', '/dakar/coiffeuse', '/prestataires/salon-jeri-dakar'])
      expect(langueDeLAdresse(c)).toBe('fr');
    for (const c of ['/en', '/en/services/photographer', '/en/dakar']) expect(langueDeLAdresse(c)).toBe('en');
    for (const c of ['/compte', '/messages/1', '/recherche', '/prestataires/x/reserver', '/inconnue', '/dakar/a/b'])
      expect(langueDeLAdresse(c)).toBeNull();
    expect(aUnJumeau('/connexion')).toBe(false);
  });
  it('passe d’une version à l’autre', () => {
    expect(versionDans('en', '/dakar')).toBe('/en/dakar');
    expect(versionDans('fr', '/en/dakar')).toBe('/dakar');
    expect(versionDans('fr', '/en')).toBe('/');
  });
});

describe('slugs', () => {
  it('sans accent ni ponctuation', () => {
    expect(slugifier('Décorateur / décoratrice')).toBe('decorateur-decoratrice');
    expect(slugifier('Cœur & Âme')).toBe('coeur-ame');
  });
  it('les adresses anglaises du catalogue sont uniques et non vides', () => {
    const slugs = Object.values(catalogueEn).map((en) => slugAnglais(en, 'repli'));
    expect(slugs.every((s) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s))).toBe(true);
    expect(new Set(slugs).size).toBe(slugs.length);
  });
});

describe('textes des métadonnées', () => {
  it('un JSON-LD ne peut pas fermer sa balise script', () => {
    const sortie = jsonLd({ name: '</script><script>alert(1)</script>' });
    expect(sortie).not.toContain('</script>');
    expect(JSON.parse(sortie).name).toBe('</script><script>alert(1)</script>');
  });
  it('une description reste courte et coupée sur un mot', () => {
    const r = resume('mot '.repeat(80), 160);
    expect(r.length).toBeLessThanOrEqual(160);
    expect(r.endsWith('…')).toBe(true);
  });
});
