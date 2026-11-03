import { expect, test } from '@playwright/test';

// Lecture seule : aucun compte ni jeu de données n'est créé pour ces parcours.
test.beforeEach(async ({ context, baseURL }) => {
  await context.addCookies([{ name: 'consentement', value: 'refus', url: baseURL! }]);
});
for (const langue of ['fr', 'en'] as const) {
  const opposee = langue === 'fr' ? 'en' : 'fr';
  test(`texte juridique : lien ${langue}, navigation puis choix ${opposee}`, async ({ page, context, baseURL }) => {
    await context.addCookies([{ name: 'langue', value: opposee, url: baseURL! }]);
    await page.goto(`/conditions?langue=${langue}`, { waitUntil: 'networkidle' });
    await expect(page.locator('html')).toHaveAttribute('lang', langue);
    if (langue === 'en') {
      await expect(page.getByRole('note')).not.toContainText(/\b(janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre)\b/i);
    }
    const pied = page.locator('footer');
    await pied.getByRole('link', { name: langue === 'en' ? 'Privacy' : 'Confidentialité', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/confidentialite\\?langue=${langue}$`));
    await expect(page.locator('html')).toHaveAttribute('lang', langue);
    await pied.getByRole('button', { name: opposee === 'fr' ? 'Français' : 'English', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/confidentialite\\?langue=${opposee}$`));
    await expect(page.locator('html')).toHaveAttribute('lang', opposee);
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', opposee);
  });
}

test('page anglaise : garde la langue vers une page sans jumeau malgré un ancien cookie français', async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: 'langue', value: 'fr', url: baseURL! }]);
  await page.goto('/en', { waitUntil: 'networkidle' });
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await page.getByRole('navigation').first().getByRole('link', { name: 'Search', exact: true }).click();
  await expect(page).toHaveURL(/\/recherche$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
});

test('préchargement anglais : ne change pas le cookie français', async ({ request }) => {
  const reponse = await request.get('/en', { headers: { Cookie: 'langue=fr', 'next-router-prefetch': '1', rsc: '1', 'sec-fetch-mode': 'cors', 'sec-fetch-dest': 'empty' } });
  expect(reponse.status()).toBe(200);
  expect(reponse.headers()['set-cookie'] ?? '').not.toContain('langue=en');
});
