import { describe, expect, it } from 'vitest';
import { connexion, connexionIdentifiant, inscription, motDePasse, nomComplet, nouveauMessage, nouvelleAdresse, valeurParametre } from './index';

describe('schémas de saisie partagés (site et application)', () => {
  it('connexion : adresse nettoyée et vérifiée, mot de passe exigé', () => {
    expect(connexion.parse({ email: '  awa@exemple.sn ', password: 'x' }).email).toBe('awa@exemple.sn');
    expect(connexion.safeParse({ email: 'pas-une-adresse', password: 'x' }).success).toBe(false);
    expect(connexion.safeParse({ email: 'awa@exemple.sn', password: '' }).success).toBe(false);
  });

  it('connexion par e-mail ou par numéro : un seul champ', () => {
    expect(connexionIdentifiant.parse({ identifiant: ' awa@exemple.sn ', password: 'x' })).toEqual({ mode: 'email', email: 'awa@exemple.sn', password: 'x' });
    expect(connexionIdentifiant.parse({ identifiant: '77 123 45 67', password: 'x' })).toEqual({ mode: 'telephone', telephone: '+221771234567', password: 'x' });
    expect(connexionIdentifiant.parse({ identifiant: '+33 6 12 34 56 78', password: 'x' })).toEqual({ mode: 'telephone', telephone: '+33612345678', password: 'x' });
    expect(connexionIdentifiant.safeParse({ identifiant: 'awa@', password: 'x' }).success).toBe(false);
    expect(connexionIdentifiant.safeParse({ identifiant: '12345', password: 'x' }).success).toBe(false);
    expect(connexionIdentifiant.safeParse({ identifiant: '77 123 45 67', password: '' }).success).toBe(false);
  });

  it('mot de passe : 8 caractères, une minuscule, une majuscule, un chiffre', () => {
    expect(motDePasse.safeParse('Court1').success).toBe(false);
    expect(motDePasse.safeParse('sansmajuscule1').success).toBe(false);
    expect(motDePasse.safeParse('SANSMINUSCULE1').success).toBe(false);
    expect(motDePasse.safeParse('SansChiffre').success).toBe(false);
    expect(motDePasse.safeParse('Valable123').success).toBe(true);
  });

  it('inscription : nom borné comme en base, rôle connu', () => {
    const base = { email: 'awa@exemple.sn', password: 'Valable123', nom_complet: 'Awa Diop', role: 'client', telephone: '77 123 45 67' };
    expect(inscription.safeParse(base).success).toBe(true);
    expect(inscription.parse(base).telephone).toBe('+221771234567');
    expect(inscription.safeParse({ ...base, telephone: '' }).success).toBe(false);
    expect(inscription.safeParse({ ...base, telephone: '33 821 00 00' }).success).toBe(false);
    expect(inscription.parse({ ...base, telephone: '0033612345678' }).telephone).toBe('+33612345678');
    expect(inscription.safeParse({ ...base, role: 'admin' }).success).toBe(false);
    expect(nomComplet.safeParse('A').success).toBe(false);
    expect(nomComplet.safeParse('x'.repeat(121)).success).toBe(false);
  });

  it('message : vide ou trop long refusé, conversation obligatoire', () => {
    const conversation_id = '3f2b8c1e-1111-4222-8333-444455556666';
    expect(nouveauMessage.safeParse({ conversation_id, contenu: '   ' }).success).toBe(false);
    expect(nouveauMessage.safeParse({ conversation_id, contenu: 'x'.repeat(2001) }).success).toBe(false);
    expect(nouveauMessage.safeParse({ conversation_id, contenu: 'Bonjour' }).success).toBe(true);
    expect(nouveauMessage.safeParse({ conversation_id: 'pas-un-id', contenu: 'Bonjour' }).success).toBe(false);
  });

  it('nouvelle adresse e-mail : format et longueur', () => {
    expect(nouvelleAdresse.safeParse({ email: 'nouvelle@exemple.sn' }).success).toBe(true);
    expect(nouvelleAdresse.safeParse({ email: `${'x'.repeat(250)}@a.sn` }).success).toBe(false);
  });

  it('paramètre de l’administration : entier, dans ses bornes', () => {
    const v = valeurParametre(12, 168);
    expect(v.safeParse(48).success).toBe(true);
    expect(v.safeParse(11).success).toBe(false);
    expect(v.safeParse(169).success).toBe(false);
    expect(v.safeParse(24.5).success).toBe(false);
    expect(valeurParametre(null, null).safeParse(1000).success).toBe(true);
  });
});
