#!/usr/bin/env node
/**
 * Petit client de l'API App Store Connect.
 *
 * Le compte de Khady étant de type Individuel, Apple ne permet pas de nous
 * donner l'accès au portail des certificats : la clé d'API est la seule voie.
 * Ce script s'en sert pour les gestes qu'on ne peut pas faire à la main.
 *
 *   node scripts/apple-api.mjs etat            # équipe, identifiants déclarés
 *   node scripts/apple-api.mjs enregistrer     # déclare sn.presta.app et le push
 *   node scripts/apple-api.mjs builds          # builds envoyées, la plus récente d'abord
 *   node scripts/apple-api.mjs groupes         # groupes de testeurs et leurs builds
 *
 * La clé privée ne quitte jamais la machine : elle sert à signer un jeton de
 * vingt minutes, et c'est ce jeton qui part chez Apple.
 */
import { createSign } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const IDENTIFIANT = 'sn.presta.app';
const NOM = 'Presta Konnect';
const API = 'https://api.appstoreconnect.apple.com';

function reglages() {
  const fichier = join(homedir(), 'Developer/presta-cles/apple.env');
  const env = Object.fromEntries(
    readFileSync(fichier, 'utf8')
      .split('\n')
      .filter((l) => l.includes('=') && !l.trimStart().startsWith('#'))
      .map((l) => {
        const i = l.indexOf('=');
        return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
      })
  );
  const cle = join(homedir(), `.appstoreconnect/private_keys/AuthKey_${env.APPLE_KEY_ID}.p8`);
  return { ...env, cle: readFileSync(cle, 'utf8') };
}

function base64url(donnees) {
  return Buffer.from(donnees).toString('base64url');
}

function jeton({ APPLE_KEY_ID, APPLE_ISSUER_ID, cle }) {
  const maintenant = Math.floor(Date.now() / 1000);
  const entete = base64url(JSON.stringify({ alg: 'ES256', kid: APPLE_KEY_ID, typ: 'JWT' }));
  const charge = base64url(JSON.stringify({
    iss: APPLE_ISSUER_ID,
    iat: maintenant,
    exp: maintenant + 1200,
    aud: 'appstoreconnect-v1',
  }));
  // `ieee-p1363` : Apple attend la signature brute, pas l'encodage DER.
  const signature = createSign('SHA256')
    .update(`${entete}.${charge}`)
    .sign({ key: cle, dsaEncoding: 'ieee-p1363' })
    .toString('base64url');
  return `${entete}.${charge}.${signature}`;
}

async function appel(jwt, methode, chemin, corps) {
  const reponse = await fetch(API + chemin, {
    method: methode,
    headers: {
      Authorization: `Bearer ${jwt}`,
      ...(corps ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(corps ? { body: JSON.stringify(corps) } : {}),
  });
  const texte = await reponse.text();
  if (!reponse.ok) {
    throw new Error(`${methode} ${chemin} → ${reponse.status}\n${texte.slice(0, 600)}`);
  }
  return texte ? JSON.parse(texte) : null;
}

async function trouverIdentifiant(jwt) {
  const r = await appel(jwt, 'GET',
    `/v1/bundleIds?filter[identifier]=${encodeURIComponent(IDENTIFIANT)}&limit=1`);
  return r.data[0] ?? null;
}

async function etat(jwt) {
  const existant = await trouverIdentifiant(jwt);
  if (!existant) {
    console.log(`${IDENTIFIANT} : pas encore déclaré.`);
    return;
  }
  console.log(`${IDENTIFIANT} : déclaré`);
  console.log(`  nom        : ${existant.attributes.name}`);
  console.log(`  équipe     : ${existant.attributes.seedId}`);
  const caps = await appel(jwt, 'GET', `/v1/bundleIds/${existant.id}/bundleIdCapabilities`);
  const noms = caps.data.map((c) => c.attributes.capabilityType).sort();
  console.log(`  capacités  : ${noms.join(', ') || 'aucune'}`);
}

async function enregistrer(jwt) {
  let identifiant = await trouverIdentifiant(jwt);

  if (identifiant) {
    console.log(`${IDENTIFIANT} : déjà déclaré, conservé.`);
  } else {
    const cree = await appel(jwt, 'POST', '/v1/bundleIds', {
      data: {
        type: 'bundleIds',
        attributes: { identifier: IDENTIFIANT, name: NOM, platform: 'IOS' },
      },
    });
    identifiant = cree.data;
    console.log(`${IDENTIFIANT} : déclaré.`);
  }

  const caps = await appel(jwt, 'GET', `/v1/bundleIds/${identifiant.id}/bundleIdCapabilities`);
  const deja = caps.data.some((c) => c.attributes.capabilityType === 'PUSH_NOTIFICATIONS');
  if (deja) {
    console.log('Notifications push : déjà activées.');
  } else {
    // Le projet généré demande déjà l'autorisation « aps-environment » :
    // sans cette capacité, la signature échoue.
    await appel(jwt, 'POST', '/v1/bundleIdCapabilities', {
      data: {
        type: 'bundleIdCapabilities',
        attributes: { capabilityType: 'PUSH_NOTIFICATIONS' },
        relationships: { bundleId: { data: { type: 'bundleIds', id: identifiant.id } } },
      },
    });
    console.log('Notifications push : activées.');
  }

  console.log(`\nIdentifiant d'équipe : ${identifiant.attributes.seedId}`);
}

async function builds(jwt) {
  const apps = await appel(jwt, 'GET', `/v1/apps?filter[bundleId]=${encodeURIComponent(IDENTIFIANT)}&limit=1`);
  if (!apps.data[0]) {
    console.log('Aucune app enregistrée pour ' + IDENTIFIANT);
    return;
  }
  const r = await appel(jwt, 'GET',
    `/v1/builds?filter[app]=${apps.data[0].id}&sort=-uploadedDate&limit=10&include=preReleaseVersion`);
  const versions = Object.fromEntries((r.included ?? []).map((v) => [v.id, v.attributes.version]));
  for (const b of r.data) {
    const v = versions[b.relationships?.preReleaseVersion?.data?.id] ?? '?';
    console.log(`${v} (${b.attributes.version}) · ${b.attributes.processingState} · ${b.attributes.uploadedDate}`);
  }
}

async function groupes(jwt) {
  const apps = await appel(jwt, 'GET', `/v1/apps?filter[bundleId]=${encodeURIComponent(IDENTIFIANT)}&limit=1`);
  const r = await appel(jwt, 'GET', `/v1/apps/${apps.data[0].id}/betaGroups`);
  for (const g of r.data) {
    const b = await appel(jwt, 'GET', `/v1/betaGroups/${g.id}/builds?limit=10`);
    const a = g.attributes;
    console.log(`${a.name} · ${a.isInternalGroup ? 'interne' : 'externe'} · distribution auto : ${a.hasAccessToAllBuilds ? 'oui' : 'non'}`);
    console.log(`  builds : ${b.data.map((x) => x.attributes.version).join(', ') || 'aucune'}`);
  }
}

// État de préparation uniquement : aucun POST/PATCH, aucun identifiant de
// connexion ou contact privé affiché dans le rapport.
async function beta(jwt) {
  const apps = await appel(jwt, 'GET', `/v1/apps?filter[bundleId]=${encodeURIComponent(IDENTIFIANT)}&limit=1`);
  const app = apps.data[0];
  if (!app) throw new Error('Application absente de ce compte.');
  const [revue, localisations, versions, groupesBeta] = await Promise.all([
    appel(jwt, 'GET', `/v1/apps/${app.id}/betaAppReviewDetail`),
    appel(jwt, 'GET', `/v1/apps/${app.id}/betaAppLocalizations`),
    appel(jwt, 'GET', `/v1/builds?filter[app]=${app.id}&sort=-uploadedDate&limit=3&include=buildBetaDetail,preReleaseVersion`),
    appel(jwt, 'GET', `/v1/apps/${app.id}/betaGroups`),
  ]);
  const details = revue.data?.attributes ?? {};
  const presents = (obj, champs) => Object.fromEntries(champs.map((c) => [c, Boolean(obj[c])]));
  const inclus = Object.fromEntries((versions.included ?? []).map((v) => [v.id, v]));
  console.log(JSON.stringify({
    date: new Date().toISOString(), bundleId: IDENTIFIANT,
    revue: {
      ...presents(details, ['contactFirstName', 'contactLastName', 'contactPhone', 'contactEmail', 'demoAccountName', 'demoAccountPassword', 'notes']),
      demoAccountRequired: details.demoAccountRequired,
    },
    localisations: localisations.data.map((l) => ({ locale: l.attributes.locale,
      ...presents(l.attributes, ['description', 'feedbackEmail', 'privacyPolicyUrl', 'marketingUrl']) })),
    builds: versions.data.map((b) => ({ build: b.attributes.version,
      version: inclus[b.relationships?.preReleaseVersion?.data?.id]?.attributes.version,
      traitement: b.attributes.processingState, expiree: b.attributes.expired,
      expiration: b.attributes.expirationDate,
      beta: inclus[b.relationships?.buildBetaDetail?.data?.id]?.attributes,
    })),
    groupes: groupesBeta.data.map((g) => ({ nom: g.attributes.name, interne: g.attributes.isInternalGroup,
      lienPublicActive: g.attributes.publicLinkEnabled ?? false })),
  }, null, 2));
}

const actions = { etat, enregistrer, builds, groupes, beta };
const action = actions[process.argv[2]];
if (!action) {
  console.error('Usage : node scripts/apple-api.mjs <etat|enregistrer|builds|groupes|beta>');
  process.exit(1);
}
action(jeton(reglages())).catch((e) => {
  console.error(e.message);
  process.exit(1);
});
