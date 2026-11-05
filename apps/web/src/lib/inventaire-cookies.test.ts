import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * Inventaire des cookies et du stockage local (05/11/2026, revue de la PR #32). Le code du site est
 * lu tel quel : chaque cookie qu'il dépose et chaque clé qu'il écrit dans le stockage du navigateur
 * doivent figurer dans `06-detail-des-cookies.md`, et inversement. Les parcours en navigateur sont
 * dans `e2e/inventaire-stockage.spec.ts`.
 */
const racine = join(__dirname, '../../../..');
const inventaire = ['docs/legal/06-detail-des-cookies.md', 'docs/legal/proposition-0.5/06-detail-des-cookies.md']
  .map((f) => join(racine, f))
  .find(existsSync)!;
const texte = readFileSync(inventaire, 'utf8');
// Première colonne des tableaux : un ou plusieurs noms entre accents graves.
const listes = new Set(
  [...texte.matchAll(/^\| (`[^|]+)\|/gm)].flatMap((m) => [...m[1].replace(/\(.*?\)/g, '').matchAll(/`([^`]+)`/g)].map((n) => n[1])),
);

function fichiers(dossier: string): string[] {
  return readdirSync(dossier).flatMap((nom) => {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) return fichiers(chemin);
    return /\.(ts|tsx)$/.test(nom) && !/\.test\.tsx?$/.test(nom) ? [chemin] : [];
  });
}
const sources = fichiers(join(__dirname, '..')).map((f) => readFileSync(f, 'utf8')).join('\n');
const constantes = Object.fromEntries([...sources.matchAll(/const (COOKIE_[A-Z_]+) = '([^']+)'/g)].map((m) => [m[1], m[2]]));

const deposes = new Set<string>([
  ...[...sources.matchAll(/cookies\.set\(\s*'([^']+)'/g)].map((m) => m[1]),
  ...[...sources.matchAll(/cookies\.set\(\s*(COOKIE_[A-Z_]+)/g)].map((m) => constantes[m[1]]),
  ...[...sources.matchAll(/document\.cookie = `([a-z-]+)=/g)].map((m) => m[1]),
  ...[...sources.matchAll(/document\.cookie = `\$\{(COOKIE_[A-Z_]+)\}=/g)].map((m) => constantes[m[1]]),
]);
const stockes = new Set<string>([
  ...[...sources.matchAll(/(?:local|session)Storage\.setItem\(\s*'([^']+)'/g)].map((m) => m[1]),
  // Clé construite : `presta.langue.serveur.${compte}` → `presta.langue.serveur.<identifiant du compte>`
  ...[...sources.matchAll(/const cle = `(presta\.[a-z.]+)\$\{\w+\}`/g)].map((m) => `${m[1]}<identifiant du compte>`),
]);

describe('inventaire des cookies et du stockage du site', () => {
  it('le code dépose bien des cookies et écrit dans le stockage (le relevé fonctionne)', () => {
    expect([...deposes].sort()).toEqual(['consentement', 'langue', 'presta-activite', 'presta-apercu', 'presta-ouverture']);
    expect([...stockes].sort()).toEqual(['presta.langue', 'presta.langue.serveur.<identifiant du compte>']);
    expect(sources).not.toMatch(/sessionStorage\.setItem|indexedDB\.open/);
    // Toute écriture passe par une clé que le relevé sait lire : un littéral, ou la variable `cle`.
    const ecritures = [...sources.matchAll(/Storage\.setItem\(\s*([^,]+),/g)].map((m) => m[1].trim());
    expect(ecritures.filter((cle) => !/^'[^']+'$/.test(cle) && cle !== 'cle')).toEqual([]);
    const cookiesEcrits = [...sources.matchAll(/document\.cookie = `([^=]+)=/g)].map((m) => m[1]);
    expect(cookiesEcrits.filter((nom) => !/^[a-z-]+$/.test(nom) && !/^\$\{COOKIE_[A-Z_]+\}$/.test(nom))).toEqual([]);
  });

  it('chaque cookie et chaque clé du code figurent dans le détail des cookies', () => {
    for (const nom of [...deposes, ...stockes]) expect(listes, `« ${nom} » absent de ${inventaire}`).toContain(nom);
  });

  it('le détail ne liste rien que le code ou les services tiers ne déposent', () => {
    // Posés par @supabase/ssr (relevés en navigateur par e2e/inventaire-stockage.spec.ts).
    const tiers = ['sb-…-auth-token', 'sb-…-auth-token-code-verifier', 'sb-…-auth-token-flows-code-verifier', 'sb-…-auth-token-flow-<empreinte>-code-verifier'];
    for (const nom of listes) expect([...deposes, ...stockes, ...tiers], `« ${nom} » listé sans origine connue`).toContain(nom);
  });
});
