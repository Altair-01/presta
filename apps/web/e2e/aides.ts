import { expect, type Page } from '@playwright/test';

export async function seConnecter(page: Page, compte: { email: string; motDePasse: string }, retour = '/admin') {
  await page.goto(`/connexion?retour=${encodeURIComponent(retour)}`);
  await page.getByPlaceholder('vous@exemple.sn').fill(compte.email);
  await page.getByPlaceholder('Votre mot de passe').fill(compte.motDePasse);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page).toHaveURL(new RegExp(retour.replace(/[/?]/g, '\\$&')));
}
