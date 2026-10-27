#!/usr/bin/env node
// Liste les textes passés à t() qui n'ont pas de traduction anglaise.
//   node packages/i18n/verifier.mjs            → textes manquants
//   node packages/i18n/verifier.mjs --tous     → tous les textes, en JSON
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { en } from './src/en.ts';
import { modelesEn } from './src/modeles-en.ts';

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

// Messages des schémas de validation et libellés partagés (historique d'une réservation…),
// affichés via t() par l'app et le web : tous les fichiers du paquet, tests exceptés.
for (const fichier of readdirSync(join(racine, 'packages/schemas/src')).filter((f) => f.endsWith('.ts') && !f.endsWith('.test.ts'))) {
  const source = readFileSync(join(racine, 'packages/schemas/src', fichier), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/.*$/gm, '');
  for (const m of source.matchAll(/'([A-ZÀ-Ý][^'\n]*)'/g)) {
    if (!textes.has(m[1])) textes.set(m[1], `packages/schemas/src/${fichier}`);
  }
}

// Textes des modèles de métier (questions, aides, choix, options, unités),
// lus dans la migration qui les définit : chacun doit avoir sa traduction.
{
  const sql = readFileSync(join(racine, 'supabase/migrations/20260925100000_prestations.sql'), 'utf8').replace(/''/g, "'");
  const modeles = new Set();
  for (const m of sql.matchAll(/"(libelle|aide|unite)": "([^"]+)"/g)) modeles.add(m[2]);
  for (const m of sql.matchAll(/"choix": \[([^\]]*)\]/g)) for (const c of m[1].matchAll(/"([^"]+)"/g)) modeles.add(c[1]);
  const oublis = [...modeles].filter((t) => !(t in modelesEn));
  for (const t of oublis) console.log(`supabase/migrations/20260925100000_prestations.sql\t${t}`);
  if (oublis.length) {
    console.log(`\n${modeles.size} textes de modèles, ${oublis.length} sans traduction (packages/i18n/src/modeles-en.ts).`);
    process.exitCode = 1;
  }
}

// Paramètres de l'admin : le libellé écrit en base est en français, la page en
// donne un par clé, passé à t(). Une clé sans libellé s'y affiche en français
// sur le site en anglais (clôture, 07/10/2026).
{
  const page = readFileSync(join(racine, 'apps/web/src/app/admin/parametres/page.tsx'), 'utf8');
  const migrations = join(racine, 'supabase/migrations');
  const oublis = [];
  for (const f of readdirSync(migrations).filter((f) => f.endsWith('.sql')).sort()) {
    const sql = readFileSync(join(migrations, f), 'utf8');
    for (const insertion of sql.matchAll(/insert into public\.parametres\b[\s\S]*?;/gi)) {
      for (const c of insertion[0].matchAll(/\(\s*'([a-z_]+\.[a-z_]+)'/g)) {
        if (!page.includes(`'${c[1]}':`)) oublis.push(`supabase/migrations/${f}\t${c[1]}`);
      }
    }
  }
  for (const o of oublis) console.log(o);
  if (oublis.length) {
    console.log(`\n${oublis.length} paramètre(s) sans libellé traduit (apps/web/src/app/admin/parametres/page.tsx).`);
    process.exitCode = 1;
  }
}

if (process.argv.includes('--tous')) {
  console.log(JSON.stringify([...textes.keys()], null, 1));
} else {
  const manquants = [...textes].filter(([texte]) => !(texte in en));
  for (const [texte, f] of manquants) console.log(`${f}\t${texte}`);
  console.log(`\n${textes.size} textes, ${manquants.length} sans traduction.`);
  process.exit(manquants.length || process.exitCode ? 1 : 0);
}
