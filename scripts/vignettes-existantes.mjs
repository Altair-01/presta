// Vignettes des photos de fiche déjà en ligne (ANO-035), une seule fois.
//
// Les photos envoyées depuis le 07/10/2026 (site, application à partir de la
// build 17) ont leur vignette (`<uid>/vignettes/<fichier>`, 640 px). Celles
// d'avant n'en ont pas : les cartes retombent sur l'original de 2000 px. Ce
// script crée les vignettes manquantes et, avec `--cache`, renvoie aussi les
// originaux avec une durée de cache d'un an (ils avaient la durée par défaut).
//
// Sans `--ecrire`, il ne fait que compter. Il écrit dans le stockage de la base
// visée : la production, c'est l'entreprise qui le lance, avec la clé de
// service du tableau de bord (jamais rangée dans le dépôt).
//
//   Base locale :
//     set -a; eval "$(supabase status -o env)"; set +a
//     node scripts/vignettes-existantes.mjs [--ecrire] [--cache]
//   Production :
//     API_URL=https://<projet>.supabase.co SERVICE_ROLE_KEY=<clé> node scripts/vignettes-existantes.mjs --ecrire --cache
//
// sharp vient avec Next (dépendance optionnelle), déjà installé.
import { createClient } from '@supabase/supabase-js';
import sharp from 'sharp';

const { API_URL, SERVICE_ROLE_KEY } = process.env;
if (!API_URL || !SERVICE_ROLE_KEY) throw new Error('API_URL et SERVICE_ROLE_KEY requis');
const ecrire = process.argv.includes('--ecrire');
const cache = process.argv.includes('--cache');
const s = createClient(API_URL, SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const MARQUE = '/object/public/fiches/';

const { data: fiches, error } = await s.from('prestataires').select('id, photos');
if (error) throw error;
const chemins = fiches
  .flatMap((f) => f.photos ?? [])
  .map((u) => (u.includes(MARQUE) ? u.slice(u.indexOf(MARQUE) + MARQUE.length) : null))
  .filter((c) => c && c.split('/').length === 2);

let faites = 0, deja = 0, echecs = 0, recaches = 0;
for (const chemin of chemins) {
  const [uid, fichier] = chemin.split('/');
  const petite = `${uid}/vignettes/${fichier}`;
  const { data: liste } = await s.storage.from('fiches').list(`${uid}/vignettes`, { search: fichier });
  const existe = (liste ?? []).some((o) => o.name === fichier);
  if (existe && !cache) { deja += 1; continue; }
  if (!ecrire) {
    if (existe) deja += 1;
    else faites += 1;
    continue;
  }
  const { data: original, error: e } = await s.storage.from('fiches').download(chemin);
  if (e || !original) { echecs += 1; console.log(`ÉCHEC  lecture ${chemin}`); continue; }
  const octets = Buffer.from(await original.arrayBuffer());
  if (!existe) {
    const vignette = await sharp(octets).rotate().resize(640, 640, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 75 }).toBuffer();
    const { error: eV } = await s.storage.from('fiches').upload(petite, vignette, { contentType: 'image/jpeg', upsert: true, cacheControl: '31536000' });
    if (eV) { echecs += 1; console.log(`ÉCHEC  vignette ${chemin} : ${eV.message}`); continue; }
    faites += 1;
  } else deja += 1;
  if (cache) {
    const { error: eC } = await s.storage.from('fiches').upload(chemin, octets, { contentType: 'image/jpeg', upsert: true, cacheControl: '31536000' });
    if (eC) console.log(`ÉCHEC  cache ${chemin} : ${eC.message}`); else recaches += 1;
  }
}
console.log(`${chemins.length} photos · vignettes ${ecrire ? 'créées' : 'à créer'} : ${faites} · déjà là : ${deja} · échecs : ${echecs}${cache ? ` · cache d'un an : ${recaches}` : ''}`);
if (!ecrire) console.log('Rien n’a été écrit (ajouter --ecrire).');
