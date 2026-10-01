// Site en mode production, branché sur la base LOCALE, pour l'audit.
//
// `.env.local` pointe vers la production : les variables sont donc imposées ici,
// et la build est refusée si le moindre fichier servi au navigateur nomme encore
// le projet distant. Rien de ce banc ne touche la production.
import { execSync, spawn } from 'node:child_process';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const web = fileURLToPath(new URL('../..', import.meta.url));
const racine = join(web, '../..');

const env = Object.fromEntries(
  execSync('supabase status -o env', { cwd: racine, encoding: 'utf8' })
    .split('\n')
    .filter((l) => /^[A-Z_]+=/.test(l))
    .map((l) => {
      const i = l.indexOf('=');
      return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, '')];
    }),
);
if (!String(env.API_URL).startsWith('http://127.0.0.1')) throw new Error('Audit : base locale uniquement');

const variables = {
  ...process.env,
  NEXT_PUBLIC_SUPABASE_URL: env.API_URL,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: env.ANON_KEY,
  NEXT_TELEMETRY_DISABLED: '1',
};

execSync('npx next build', { cwd: web, env: variables, stdio: 'inherit' });

// Garde-fou : aucun fichier servi ne doit viser le projet distant.
const projetDistant = /[a-z]{20}\.supabase\.co/;
function parcourir(dossier) {
  for (const nom of readdirSync(dossier)) {
    const chemin = join(dossier, nom);
    if (statSync(chemin).isDirectory()) parcourir(chemin);
    else if (/\.(js|html|json)$/.test(nom) && projetDistant.test(readFileSync(chemin, 'utf8'))) {
      throw new Error(`Audit : la build vise encore la production (${chemin})`);
    }
  }
}
parcourir(join(web, '.next/static'));

spawn('npx', ['next', 'start', '--port', '3400'], { cwd: web, env: variables, stdio: 'inherit' });
