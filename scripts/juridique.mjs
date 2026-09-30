#!/usr/bin/env node
// Recopie les textes juridiques publics de docs/legal vers le site.
//
// docs/legal reste la seule source : c'est là que l'avocat relit et que l'on
// corrige. Le site embarque une copie compilée, pour ne rien lire sur le
// disque à l'exécution. Les encadrés (lignes « > ») sont des notes de travail
// destinées à la relecture : ils ne partent pas sur le site.
//
//   node scripts/juridique.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const racine = join(dirname(fileURLToPath(import.meta.url)), '..');
const sources = {
  mentions: '01-mentions-legales.md',
  conditions: '02-conditions-generales-utilisation.md',
  confidentialite: '03-politique-de-confidentialite.md',
};

let version = null;
const textes = {};
for (const [cle, fichier] of Object.entries(sources)) {
  const brut = readFileSync(join(racine, 'docs/legal', fichier), 'utf8');
  const trouvee = brut.match(/Version (\d+\.\d+) — ([^.\n]+)\./);
  if (!trouvee) throw new Error(`${fichier} : ligne « Version x.y — date. » introuvable`);
  if (version && (version.numero !== trouvee[1] || version.date !== trouvee[2])) {
    throw new Error(`${fichier} : version ${trouvee[1]} du ${trouvee[2]}, les autres textes sont en ${version.numero} du ${version.date}`);
  }
  version = { numero: trouvee[1], date: trouvee[2] };
  textes[cle] = brut
    .split('\n')
    .filter((ligne) => !ligne.startsWith('>'))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// La version acceptée à l'inscription doit être celle des textes publiés.
const schemas = readFileSync(join(racine, 'packages/schemas/src/index.ts'), 'utf8');
const declaree = schemas.match(/VERSION_CONDITIONS = '(\d+\.\d+)'/)?.[1];
if (declaree !== version.numero) {
  throw new Error(`VERSION_CONDITIONS vaut ${declaree} dans @presta/schemas, les textes sont en ${version.numero} : aligner les deux`);
}

const sortie = join(racine, 'apps/web/src/contenu/juridique.ts');
mkdirSync(dirname(sortie), { recursive: true });
writeFileSync(
  sortie,
  `// Fichier produit par scripts/juridique.mjs depuis docs/legal : ne pas le modifier à la main.\n\n` +
    `export const VERSION_JURIDIQUE = ${JSON.stringify(version)};\n\n` +
    Object.entries(textes)
      .map(([cle, texte]) => `export const ${cle} = ${JSON.stringify(texte)};\n`)
      .join('\n'),
);
console.log(`${sortie.replace(racine + '/', '')} : version ${version.numero} du ${version.date}`);
