import { expect, test, type Page } from '@playwright/test';
import { lire } from './outils';

// Audit UX/UI du 05/10/2026 — retour des testeurs : « pas de possibilité de
// lire le mot de passe saisi ». Chaque champ de mot de passe du site a un
// bouton Afficher / Masquer (components/ChampMotDePasse.tsx).

async function verifierBascule(page: Page, valeur: string) {
  const champ = page.locator('.mot-de-passe input');
  const bouton = page.locator('.mot-de-passe button.oeil');
  await expect(champ).toHaveAttribute('type', 'password');
  await expect(bouton).toHaveAttribute('aria-label', 'Afficher le mot de passe');
  await expect(bouton).toHaveAttribute('type', 'button');
  await champ.fill(valeur);
  const avant = page.url();
  const appels: string[] = [];
  // Le signal d'activité de la session (/api/activite) n'est pas un envoi du formulaire.
  page.on('request', (r) => r.method() === 'POST' && !r.url().includes('/api/activite') && appels.push(r.url()));
  await bouton.click();
  await expect(champ).toHaveAttribute('type', 'text');
  await expect(bouton).toHaveAttribute('aria-label', 'Masquer le mot de passe');
  await expect(champ).toHaveValue(valeur);
  await bouton.click();
  await expect(champ).toHaveAttribute('type', 'password');
  await expect(champ).toHaveValue(valeur);
  // Le bouton ne soumet jamais le formulaire.
  expect(page.url()).toBe(avant);
  expect(appels).toEqual([]);
}

test('MDP-001 connexion : masqué par défaut, afficher puis masquer, valeur conservée, rien d’envoyé', async ({ page }) => {
  await page.goto('/connexion');
  await expect(page.locator('.mot-de-passe input')).toHaveAttribute('autocomplete', 'current-password');
  await expect(page.locator('.mot-de-passe input')).toHaveAttribute('name', 'password');
  await verifierBascule(page, 'Essai-Visible-1');
});

test('MDP-002 inscription : bascule, règle visible pendant la saisie et liée au champ', async ({ page }) => {
  await page.goto('/inscription');
  const champ = page.locator('.mot-de-passe input');
  await expect(champ).toHaveAttribute('autocomplete', 'new-password');
  await verifierBascule(page, 'Nouveau-Mot-2');
  const aide = await champ.getAttribute('aria-describedby');
  expect(aide).toBeTruthy();
  await expect(page.locator(`[id="${aide!.split(' ')[0]}"]`)).toHaveText('8 caractères, une majuscule, un chiffre');
});

test('MDP-003 nouveau mot de passe (compte connecté) : bascule', async ({ page }) => {
  const d = lire();
  await page.goto('/connexion?retour=%2Fnouveau-mot-de-passe');
  await page.getByPlaceholder('vous@exemple.sn').fill(d.comptes.clientB.email);
  await page.getByPlaceholder('Votre mot de passe').fill(d.comptes.clientB.motDePasse);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await page.waitForURL('**/nouveau-mot-de-passe');
  await expect(page.locator('.mot-de-passe input')).toHaveAttribute('autocomplete', 'new-password');
  await verifierBascule(page, 'Change-Moi-3');
});

test('MDP-004 clavier : le bouton s’atteint à la tabulation et se déclenche à la barre d’espace', async ({ page }) => {
  await page.goto('/connexion');
  const champ = page.locator('.mot-de-passe input');
  await champ.fill('Clavier-4');
  await champ.focus();
  await page.keyboard.press('Tab');
  await expect(page.locator('.mot-de-passe button.oeil')).toBeFocused();
  await page.keyboard.press('Space');
  await expect(champ).toHaveAttribute('type', 'text');
  await page.keyboard.press('Enter');
  await expect(champ).toHaveAttribute('type', 'password');
  expect(new URL(page.url()).pathname).toBe('/connexion');
});

test.describe('téléphone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test('MDP-005 au doigt : le focus reste dans le champ (le clavier ne se ferme pas), cible de 44 px', async ({ page }) => {
    await page.goto('/connexion');
    const champ = page.locator('.mot-de-passe input');
    await champ.tap();
    await champ.fill('Doigt-5');
    await page.locator('.mot-de-passe button.oeil').tap();
    await expect(champ).toHaveAttribute('type', 'text');
    await expect(champ).toBeFocused();
    const boite = await page.locator('.mot-de-passe button.oeil').boundingBox();
    expect(boite!.width).toBeGreaterThanOrEqual(44);
    expect(boite!.height).toBeGreaterThanOrEqual(44);
  });
});
