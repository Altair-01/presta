#!/usr/bin/env node
// Liste les textes passés à t() qui n'ont pas de traduction anglaise.
//   node packages/i18n/verifier.mjs            → textes manquants
//   node packages/i18n/verifier.mjs --tous     → tous les textes, en JSON
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { en } from './src/en.ts';

const racine = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const dossiers = ['apps/mobile/src', 'apps/web/src'].map((d) => join(racine, d));

function* fichiers(dossier) {
  let entrees;
  try {
    entrees = readdirSync(dossier);
  } catch {
    return;
  }
  for (const e of entrees) {
    const chemin = join(dossier, e);
    if (statSync(chemin).isDirectory()) yield* fichiers(chemin);
    else if (/\.(tsx?|mjs)$/.test(e)) yield chemin;
  }
}

const textes = new Map();
for (const d of dossiers) {
  for (const f of fichiers(d)) {
    const source = readFileSync(f, 'utf8');
    for (const m of source.matchAll(/\bt\(\s*'((?:[^'\\]|\\.)*)'/g)) {
      const texte = m[1].replace(/\\'/g, "'").replace(/\\n/g, '\n').replace(/\\\\/g, '\\');
      if (!textes.has(texte)) textes.set(texte, f.replace(racine + '/', ''));
    }
  }
}

// Messages des schémas de validation, affichés via t() par l'app et le web.
{
  const source = readFileSync(join(racine, 'packages/schemas/src/index.ts'), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');
  for (const m of source.matchAll(/'([A-ZÀ-Ý][^'\n]*)'/g)) {
    if (!textes.has(m[1])) textes.set(m[1], 'packages/schemas/src/index.ts');
  }
}

if (process.argv.includes('--tous')) {
  console.log(JSON.stringify([...textes.keys()], null, 1));
} else {
  const manquants = [...textes].filter(([texte]) => !(texte in en));
  for (const [texte, f] of manquants) console.log(`${f}\t${texte}`);
  console.log(`\n${textes.size} textes, ${manquants.length} sans traduction.`);
  process.exit(manquants.length ? 1 : 0);
}
