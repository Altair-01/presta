import { test } from 'node:test';
import assert from 'node:assert/strict';
import { environnementNetlifyProduction as verifier } from './build-netlify-production.mjs';
const ref = 'cvqzuwkmphngmutdpule';
const cle = (role = 'anon', projet = ref) => `en-tete.${Buffer.from(JSON.stringify({role, ref:projet})).toString('base64url')}.signature-fictive`;
const env = { PRESTA_ENV:'production', NEXT_PUBLIC_SUPABASE_URL:`https://${ref}.supabase.co`, NEXT_PUBLIC_SUPABASE_ANON_KEY:cle(), NEXT_PUBLIC_SITE_URL:'https://prestakonnect.com', INDEXATION:'ouverte' };
test('conserve domaine, base et état du référencement de production', () => {
  assert.equal(verifier(env).NEXT_PUBLIC_SITE_URL, env.NEXT_PUBLIC_SITE_URL);
  assert.equal(verifier(env).INDEXATION, 'ouverte');
});
test('refuse une recette et une autre destination', () => {
  for (const valeurs of [{PRESTA_ENV:'recette'}, {PRESTA_RECETTE_REF:'recette'}, {NEXT_PUBLIC_SUPABASE_URL:'https://recette.supabase.co'}, {NEXT_PUBLIC_SITE_URL:'https://recette.netlify.app'}]) {
    assert.throws(() => verifier({...env,...valeurs}));
  }
});
test('refuse les clés privilégiées et les clés d’un autre projet', () => {
  for (const valeurs of [{NEXT_PUBLIC_SUPABASE_ANON_KEY:cle('service_role')}, {NEXT_PUBLIC_SUPABASE_ANON_KEY:cle('anon','autre')}, {SUPABASE_SERVICE_ROLE_KEY:'fictive'}, {NEXT_PUBLIC_SUPABASE_ANON_KEY:'invalide'}]) {
    assert.throws(() => verifier({...env,...valeurs}));
  }
});
test('refuse de modifier les protections à l’occasion de la migration', () => {
  for (const valeurs of [{INDEXATION:'fermee'}, {MESURE_AUDIENCE:'active'}, {CONSTRUCTION:'active'}, {NEXT_PUBLIC_TURNSTILE_SITE_KEY:'1x00000000000000000000AA'}]) {
    assert.throws(() => verifier({...env,...valeurs}));
  }
});
