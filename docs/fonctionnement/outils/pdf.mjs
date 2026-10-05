// Version PDF (A4) de la documentation, à joindre à un e-mail.
//
//   python3 docs/fonctionnement/outils/page.py && node docs/fonctionnement/outils/pdf.mjs
//   → docs/fonctionnement/presta-konnect-fonctionnement.pdf
//
// La page HTML générée est imprimée par Chromium (Playwright), avec sa mise en
// page d'impression. Il faut un accès à Internet (polices).
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const ici = dirname(fileURLToPath(import.meta.url));
const source = join(ici, '..', 'presta-konnect-fonctionnement.html');
const sortie = join(ici, '..', 'presta-konnect-fonctionnement.pdf');

const page_html = `<!doctype html><html lang="fr"><head><meta charset="utf-8"></head><body>${readFileSync(source, 'utf8')}</body></html>`;

const navigateur = await chromium.launch();
const page = await navigateur.newPage();
await page.emulateMedia({ media: 'print', colorScheme: 'light' });
await page.setContent(page_html, { waitUntil: 'networkidle' });

// Le sommaire se replie à l'écran : sur papier, il est ouvert.
await page.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)));

await page.evaluate(() => document.fonts.ready);

await page.pdf({
  path: sortie,
  format: 'A4',
  printBackground: true,
  margin: { top: '16mm', bottom: '18mm', left: '15mm', right: '15mm' },
  displayHeaderFooter: true,
  headerTemplate: '<div></div>',
  footerTemplate:
    '<div style="width:100%;padding:0 15mm;display:flex;justify-content:space-between;font-size:8px;color:#646887;font-family:-apple-system,Helvetica,Arial,sans-serif">' +
    '<span>Presta Konnect — fonctionnement de la plateforme</span>' +
    '<span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>',
});
await navigateur.close();
console.log(sortie);
