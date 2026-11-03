import { test } from 'node:test';
import assert from 'node:assert/strict';
import { environnementNetlifyRecette } from './build-netlify-recette.mjs';

const recette = {
  PRESTA_ENV: 'recette', PRESTA_RECETTE_REF: 'unhsiqsbhwavehqlsbgg',
  NEXT_PUBLIC_SUPABASE_URL: 'https://unhsiqsbhwavehqlsbgg.supabase.co',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'sb_publishable_fictive_pour_test_uniquement',
  DEPLOY_PRIME_URL: 'https://apercu--presta-recette.netlify.app',
};
test('conserve la cible fictive et utilise l’adresse exacte du déploiement', () => {
  const env = environnementNetlifyRecette(recette);
  assert.equal(env.NEXT_PUBLIC_SITE_URL, recette.DEPLOY_PRIME_URL);
  assert.equal(env.NEXT_PUBLIC_SUPABASE_URL, recette.NEXT_PUBLIC_SUPABASE_URL);
  assert.equal(env.INDEXATION, 'fermee');
});
test('refuse la production et les clés privilégiées', () => {
  for (const mauvais of [
    { PRESTA_ENV: 'production' },
    { PRESTA_RECETTE_REF: 'cvqzuwkmphngmutdpule' },
    { NEXT_PUBLIC_SUPABASE_URL: 'https://cvqzuwkmphngmutdpule.supabase.co' },
    { SUPABASE_SERVICE_ROLE_KEY: 'cle-privee-fictive' },
    { NEXT_PUBLIC_SUPABASE_ANON_KEY: 'sb_secret_fictive' },
  ]) assert.throws(() => environnementNetlifyRecette({ ...recette, ...mauvais }));
});
test('utilise HTTPS même si la métadonnée du site historique indique HTTP', () => {
  assert.equal(environnementNetlifyRecette({ ...recette, DEPLOY_PRIME_URL: 'http://presta-recette.netlify.app' }).NEXT_PUBLIC_SITE_URL, 'https://presta-recette.netlify.app');
});
test('refuse indexation, mesure et adresses extérieures', () => {
  for (const mauvais of [
    { INDEXATION: 'ouverte' }, { MESURE_AUDIENCE: 'active' },
    ...['https://prestakonnect.com', 'https://site.netlify.app.exemple.com', 'https://site.netlify.app/chemin', 'https://nom:secret@site.netlify.app'].map(DEPLOY_PRIME_URL => ({ DEPLOY_PRIME_URL })),
  ]) assert.throws(() => environnementNetlifyRecette({ ...recette, ...mauvais }));
});
