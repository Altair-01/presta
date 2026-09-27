import { expect, test } from '@playwright/test';
import { lire } from './local';
import { seConnecter } from './aides';

/** Chaque page de l'administration s'ouvre, sans état d'erreur ni refus, pour un Super Admin. */
test('toutes les pages de l’administration se chargent', async ({ page }) => {
  const d = lire();
  await seConnecter(page, d.comptes.super);
  const pages: [string, string][] = [
    ['/admin', 'Tableau de bord'],
    ['/admin/reservations', 'Réservations'],
    ['/admin/paiements', 'Paiements'],
    ['/admin/utilisateurs?role=client', 'Clients'],
    ['/admin/prestataires', 'Prestataires'],
    ['/admin/equipe', 'Administrateurs'],
    ['/admin/catalogue', 'Catalogue'],
    ['/admin/catalogue?onglet=prestations', 'Catalogue'],
    ['/admin/zones', 'Zones'],
    ['/admin/avis', 'Avis'],
    ['/admin/moderation', 'Modération'],
    ['/admin/notifications', 'Notifications'],
    ['/admin/notifications?onglet=push', 'Notifications'],
    ['/admin/journal', 'Journal d’audit'],
    ['/admin/statistiques', 'Statistiques'],
    ['/admin/litiges', 'Litiges'],
    ['/admin/donnees', 'Données personnelles'],
    ['/admin/securite', 'Sécurité'],
    ['/admin/parametres', 'Paramètres'],
    [`/admin/prestataires/${d.fiche}?onglet=prestations`, d.nomFiche],
    [`/admin/utilisateurs/${d.comptes.client.id}`, `E2E client ${d.suffixe}`],
    [`/admin/reservations/${d.reservation}`, `Réservation #${d.reservation.slice(0, 8)}`],
  ];
  const erreurs: string[] = [];
  page.on('console', (m) => m.type() === 'error' && erreurs.push(m.text()));
  for (const [adresse, titre] of pages) {
    await page.goto(adresse);
    await expect(page.getByRole('heading', { level: 1, name: titre })).toBeVisible();
    await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
    await expect(page.getByText('Une erreur est survenue')).toHaveCount(0);
    await expect(page.getByText('Accès refusé')).toHaveCount(0);
  }
  expect(erreurs.filter((e) => /Content Security Policy|Uncaught|TypeError/.test(e))).toEqual([]);
});
