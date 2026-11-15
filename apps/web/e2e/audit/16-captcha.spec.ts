import { expect, test, type Request } from '@playwright/test';

// SCRUM-89 (ANO-013) — CAPTCHA Turnstile. Sur la base locale, le site prend la
// clé d'essai de Cloudflare, toujours valide : les formulaires doivent joindre
// son jeton factice. Le refus par le serveur se vérifie en activant le CAPTCHA
// dans supabase/config.toml (voir le commentaire de [auth.captcha]).
const JETON_ESSAI = 'XXXX.DUMMY.TOKEN.XXXX';

const corps = (r: Request) => {
  try {
    return r.postDataJSON() as { gotrue_meta_security?: { captcha_token?: string } } | null;
  } catch {
    return null;
  }
};

test('CAPTCHA-001 connexion : le jeton accompagne l’appel', async ({ page }) => {
  await page.goto('/connexion');
  await page.getByPlaceholder('vous@exemple.sn').fill('personne@audit.test');
  await page.getByPlaceholder('Votre mot de passe').fill('Inexistant1');
  const appel = page.waitForRequest((r) => r.url().includes('/auth/v1/token') && r.method() === 'POST');
  await page.getByRole('button', { name: 'Se connecter' }).click();
  expect(corps(await appel)?.gotrue_meta_security?.captcha_token).toBe(JETON_ESSAI);
  await expect(page.locator('form.carte p.erreur')).toHaveText('E-mail ou mot de passe incorrect.');
});

test('CAPTCHA-002 inscription : le jeton accompagne l’appel', async ({ page }) => {
  // L'appel est intercepté : aucun compte créé.
  let jeton: string | undefined;
  await page.route('**/auth/v1/signup**', (route) => {
    jeton = corps(route.request())?.gotrue_meta_security?.captcha_token;
    return route.fulfill({ status: 400, json: { code: 'essai', msg: 'essai' } });
  });
  await page.goto('/inscription');
  await page.locator('input[name=nom_complet]').fill('Audit Captcha');
  // Portable obligatoire depuis le 13/10/2026 (numéro de test, l'appel est intercepté).
  await page.locator('input[name=telephone]').fill('77 000 00 01');
  await page.getByPlaceholder('vous@exemple.sn').fill('personne@audit.test');
  await page.locator('input[name=password]').fill('Inexistant1');
  await page.getByRole('button', { name: 'Créer mon compte' }).click();
  await expect(page.locator('form.carte p.erreur')).toContainText('Inscription impossible pour le moment');
  expect(jeton).toBe(JETON_ESSAI);
});

test('CAPTCHA-003 mot de passe oublié : le jeton part avec la demande', async ({ page }) => {
  // La demande passe par une action serveur : le jeton est l'un de ses arguments.
  await page.goto('/mot-de-passe-oublie');
  await page.locator('form.carte input[type=email]').fill('personne@audit.test');
  const appel = page.waitForRequest((r) => r.method() === 'POST' && !!r.headers()['next-action']);
  await page.getByRole('button', { name: 'Envoyer le lien' }).click();
  expect((await appel).postData()).toContain(JETON_ESSAI);
  await expect(page.getByText('Si un compte correspond à personne@audit.test')).toBeVisible();
});

test('CAPTCHA-004 widget invisible tant que Cloudflare ne demande rien : pas d’espace en plus', async ({ page }) => {
  await page.goto('/connexion');
  await expect(page.locator('form.carte .captcha')).toHaveClass(/hors-flux/);
  const ecart = await page.locator('form.carte').evaluate((f) => {
    const champ = f.querySelector('input[name=password]')!.closest('.champ')!.getBoundingClientRect();
    const bouton = f.querySelector('button[type=submit]')!.getBoundingClientRect();
    return { ecart: Math.round(bouton.top - champ.bottom), gap: parseFloat(getComputedStyle(f).rowGap) };
  });
  expect(ecart.ecart).toBe(ecart.gap);
});
