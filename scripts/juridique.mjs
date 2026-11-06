#!/usr/bin/env node
// Recopie les textes juridiques publics de docs/legal vers le site.
//
// docs/legal reste la seule source : c'est là que l'avocat relit et que l'on
// corrige. Le site embarque une copie compilée, pour ne rien lire sur le
// disque à l'exécution. Les encadrés (lignes « > ») sont des notes de travail
// destinées à la relecture : ils ne partent pas sur le site.
//
//   node scripts/juridique.mjs
import { existsSync, readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const racine = join(dirname(fileURLToPath(import.meta.url)), '..');
const sources = {
  mentions: '01-mentions-legales.md',
  conditions: '02-conditions-generales-utilisation.md',
  confidentialite: '03-politique-de-confidentialite.md',
};
// Publiés seulement s'ils sont dans docs/legal (sinon la page répond 404) : le détail des cookies
// est publié depuis la version 0.5 (docs/legal/publication-0.5.md).
const facultatifs = { cookies: '06-detail-des-cookies.md' };
for (const [cle, fichier] of Object.entries(facultatifs)) {
  if (existsSync(join(racine, 'docs/legal', fichier))) sources[cle] = fichier;
}

let version = null;
const mois = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const textes = {};
for (const [cle, fichier] of Object.entries(sources)) {
  const brut = readFileSync(join(racine, 'docs/legal', fichier), 'utf8');
  const trouvee = brut.match(/Version (\d+\.\d+) — ([^.\n]+)\./);
  if (!trouvee) throw new Error(`${fichier} : ligne « Version x.y — date. » introuvable`);
  if (version && (version.numero !== trouvee[1] || version.date !== trouvee[2])) {
    throw new Error(`${fichier} : version ${trouvee[1]} du ${trouvee[2]}, les autres textes sont en ${version.numero} du ${version.date}`);
  }
  const date = trouvee[2].match(/^(\d{1,2}) (\S+) (\d{4})$/);
  if (!date || !mois.includes(date[2])) throw new Error(`${fichier} : date de version illisible`);
  const dateIso = `${date[3]}-${String(mois.indexOf(date[2]) + 1).padStart(2, '0')}-${date[1].padStart(2, '0')}`;
  const jour = new Date(`${dateIso}T12:00:00Z`);
  if (!Number.isFinite(jour.getTime()) || jour.toISOString().slice(0, 10) !== dateIso) throw new Error(`${fichier} : date de version invalide`);
  version = { numero: trouvee[1], date: trouvee[2], dateIso };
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

// Versions précédentes (docs/legal/archives/<x.y>/, 06/11/2026) : consultables pendant la transition
// vers la version applicable (docs/legal/annonce-0.5.md), aux adresses /<texte>/<x.y>. Le texte est
// celui que le site a réellement servi en dernier sous ce numéro (0.4 : source 169843b, compilée à
// l'identique dans 4a674e8) — une correction écrite ensuite sans être publiée n'y entre pas (revue
// Codex R33-2). Seuls ses liens vers un autre texte juridique restent dans la même version (une
// archive ne renvoie pas vers la version suivante).
const archives = {};
const dossierArchives = join(racine, 'docs/legal/archives');
if (existsSync(dossierArchives)) {
  for (const numero of readdirSync(dossierArchives).sort()) {
    if (!/^\d+\.\d+$/.test(numero)) continue;
    if (numero === version.numero) throw new Error(`archives/${numero} : c'est la version applicable, pas une archive`);
    const archive = {};
    for (const cle of ['mentions', 'conditions', 'confidentialite']) {
      const brut = readFileSync(join(dossierArchives, numero, sources[cle]), 'utf8');
      const trouvee = brut.match(/Version (\d+\.\d+) — ([^.\n]+)\./);
      if (trouvee?.[1] !== numero) throw new Error(`archives/${numero}/${sources[cle]} : ligne « Version ${numero} — date. » introuvable`);
      const date = trouvee[2].match(/^(\d{1,2}) (\S+) (\d{4})$/);
      if (!date || !mois.includes(date[2])) throw new Error(`archives/${numero}/${sources[cle]} : date de version illisible`);
      if (archive.date && archive.date !== trouvee[2]) throw new Error(`archives/${numero} : dates de version différentes`);
      archive.numero = numero;
      archive.date = trouvee[2];
      archive.dateIso = `${date[3]}-${String(mois.indexOf(date[2]) + 1).padStart(2, '0')}-${date[1].padStart(2, '0')}`;
      archive[cle] = brut
        .split('\n')
        .filter((ligne) => !ligne.startsWith('>'))
        .join('\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
        .replace(/\]\(\/(mentions-legales|conditions|confidentialite)\)/g, `](/$1/${numero})`);
    }
    archives[numero] = archive;
  }
}

// La version précédente annoncée (@presta/schemas) doit être une archive publiée.
const precedente = readFileSync(join(racine, 'packages/schemas/src/juridique.ts'), 'utf8').match(/VERSION_PRECEDENTE = '(\d+\.\d+)'/)?.[1];
if (precedente && !archives[precedente]) {
  throw new Error(`VERSION_PRECEDENTE vaut ${precedente} dans @presta/schemas, mais docs/legal/archives/${precedente} n'existe pas`);
}

const sortie = join(racine, 'apps/web/src/contenu/juridique.ts');
mkdirSync(dirname(sortie), { recursive: true });
writeFileSync(
  sortie,
  `// Fichier produit par scripts/juridique.mjs depuis docs/legal : ne pas le modifier à la main.\n\n` +
    `export const VERSION_JURIDIQUE = ${JSON.stringify(version)};\n\n` +
    Object.entries(textes)
      .map(([cle, texte]) => `export const ${cle} = ${JSON.stringify(texte)};\n`)
      .join('\n') +
    Object.keys(facultatifs)
      .filter((cle) => !(cle in textes))
      .map((cle) => `\nexport const ${cle}: string | null = null;\n`)
      .join('') +
    `\nexport type ArchiveJuridique = { numero: string; date: string; dateIso: string; mentions: string; conditions: string; confidentialite: string };\n` +
    `export const ARCHIVES: Record<string, ArchiveJuridique> = ${JSON.stringify(archives)};\n`,
);
console.log(`${sortie.replace(racine + '/', '')} : version ${version.numero} du ${version.date}, archives : ${Object.keys(archives).join(', ') || 'aucune'}`);
