#!/usr/bin/env node
/**
 * Identité de signature iOS : certificat de distribution et profil App Store.
 *
 * La signature automatique de Xcode réclame un profil de *développement*, donc
 * un appareil déclaré dans l'équipe — que nous n'avons pas, et qui n'a rien à
 * voir avec un envoi sur TestFlight. On crée donc l'identité à la main, par
 * l'API, et on signe en mode manuel.
 *
 *   node scripts/apple-signature.mjs creer
 *
 * La clé privée du certificat est écrite dans ~/Developer/presta-cles/. C'est
 * l'identité de signature de l'entreprise, au même titre que la clé Android :
 * la perdre oblige à en créer une autre, et le nombre de certificats de
 * distribution est limité par Apple.
 */
import { execFileSync } from 'node:child_process';
import { createSign } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const IDENTIFIANT = 'sn.presta.app';
const NOM_PROFIL = 'Presta Konnect App Store';
const API = 'https://api.appstoreconnect.apple.com';
const CLES = join(homedir(), 'Developer/presta-cles/apple');
const PROFILS = join(homedir(), 'Library/MobileDevice/Provisioning Profiles');

function reglages() {
  const env = Object.fromEntries(
    readFileSync(join(homedir(), 'Developer/presta-cles/apple.env'), 'utf8')
      .split('\n').filter((l) => l.includes('=') && !l.trimStart().startsWith('#'))
      .map((l) => { const i = l.indexOf('='); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; })
  );
  return {
    ...env,
    cle: readFileSync(join(homedir(), `.appstoreconnect/private_keys/AuthKey_${env.APPLE_KEY_ID}.p8`), 'utf8'),
  };
}

function jeton({ APPLE_KEY_ID, APPLE_ISSUER_ID, cle }) {
  const b = (d) => Buffer.from(d).toString('base64url');
  const n = Math.floor(Date.now() / 1000);
  const h = b(JSON.stringify({ alg: 'ES256', kid: APPLE_KEY_ID, typ: 'JWT' }));
  const p = b(JSON.stringify({ iss: APPLE_ISSUER_ID, iat: n, exp: n + 1200, aud: 'appstoreconnect-v1' }));
  const s = createSign('SHA256').update(`${h}.${p}`)
    .sign({ key: cle, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  return `${h}.${p}.${s}`;
}

async function appel(jwt, methode, chemin, corps) {
  const r = await fetch(API + chemin, {
    method: methode,
    headers: { Authorization: `Bearer ${jwt}`, ...(corps ? { 'Content-Type': 'application/json' } : {}) },
    ...(corps ? { body: JSON.stringify(corps) } : {}),
  });
  const texte = await r.text();
  if (!r.ok) throw new Error(`${methode} ${chemin} → ${r.status}\n${texte.slice(0, 700)}`);
  return texte ? JSON.parse(texte) : null;
}

function openssl(args, entree) {
  return execFileSync('openssl', args, { input: entree, encoding: 'utf8' });
}

async function creer(jwt) {
  mkdirSync(CLES, { recursive: true, mode: 0o700 });
  mkdirSync(PROFILS, { recursive: true });

  const cheminCle = join(CLES, 'distribution.key');
  const cheminCer = join(CLES, 'distribution.cer');
  const cheminP12 = join(CLES, 'distribution.p12');

  // Apple limite le nombre de certificats de distribution : on ne recrée
  // jamais celui qui existe déjà sur cette machine.
  let idCertificat;
  if (existsSync(cheminCer) && existsSync(cheminCle)) {
    console.log('→ Certificat déjà présent, conservé');
    const liste = await appel(jwt, 'GET', '/v1/certificates?limit=50');
    const empreinte = openssl(['x509', '-inform', 'DER', '-in', cheminCer, '-noout', '-serial']).trim();
    for (const c of liste.data) {
      const tmp = '/tmp/presta-cert-compare.cer';
      writeFileSync(tmp, Buffer.from(c.attributes.certificateContent, 'base64'));
      try {
        if (openssl(['x509', '-inform', 'DER', '-in', tmp, '-noout', '-serial']).trim() === empreinte) {
          idCertificat = c.id;
          console.log('   ' + c.attributes.name);
        }
      } catch { /* certificat illisible : on passe */ }
    }
    if (!idCertificat) throw new Error('Le certificat local ne correspond à aucun certificat du compte.');
  } else {
    // 1. Clé privée et demande de signature. La clé ne quitte jamais la machine.
    console.log('→ Clé privée et demande de certificat');
    openssl(['genrsa', '-out', cheminCle, '2048']);
    const csr = openssl([
      'req', '-new', '-key', cheminCle,
      '-subj', '/CN=Presta Konnect/O=Presta Konnect/C=SN',
    ]);

    console.log('→ Certificat de distribution');
    const cert = await appel(jwt, 'POST', '/v1/certificates', {
      data: {
        type: 'certificates',
        attributes: { certificateType: 'DISTRIBUTION', csrContent: csr },
      },
    });
    writeFileSync(cheminCer, Buffer.from(cert.data.attributes.certificateContent, 'base64'));
    idCertificat = cert.data.id;
    console.log('   ' + cert.data.attributes.name);
  }

  // Un .p12 réunit clé et certificat : c'est ce que le trousseau accepte.
  // Le certificat arrive en DER, et l'OpenSSL de macOS veut du PEM.
  const motdepasse = 'presta';
  const cheminPem = join(CLES, 'distribution.pem');
  openssl(['x509', '-inform', 'DER', '-in', cheminCer, '-out', cheminPem]);
  openssl(['pkcs12', '-export',
    '-inkey', cheminCle, '-in', cheminPem, '-out', cheminP12,
    '-name', 'Presta Konnect distribution', '-passout', `pass:${motdepasse}`]);

  // 4. Profil App Store. Il lie l'identifiant de lot au certificat.
  console.log('→ Profil App Store');
  const lot = await appel(jwt, 'GET',
    `/v1/bundleIds?filter[identifier]=${encodeURIComponent(IDENTIFIANT)}&limit=1`);
  if (!lot.data[0]) throw new Error(`${IDENTIFIANT} n'est pas déclaré.`);

  const anciens = await appel(jwt, 'GET',
    `/v1/profiles?filter[name]=${encodeURIComponent(NOM_PROFIL)}&limit=10`);
  for (const p of anciens.data) {
    await appel(jwt, 'DELETE', `/v1/profiles/${p.id}`);
    console.log('   ancien profil retiré');
  }

  const profil = await appel(jwt, 'POST', '/v1/profiles', {
    data: {
      type: 'profiles',
      attributes: { name: NOM_PROFIL, profileType: 'IOS_APP_STORE' },
      relationships: {
        bundleId: { data: { type: 'bundleIds', id: lot.data[0].id } },
        certificates: { data: [{ type: 'certificates', id: idCertificat }] },
      },
    },
  });
  const cheminProfil = join(PROFILS, `${profil.data.attributes.uuid}.mobileprovision`);
  writeFileSync(cheminProfil, Buffer.from(profil.data.attributes.profileContent, 'base64'));
  console.log('   ' + profil.data.attributes.name);

  console.log(`\nÀ importer dans un trousseau : ${cheminP12} (mot de passe « ${motdepasse} »)`);
  console.log(`Profil installé : ${cheminProfil}`);
  console.log(`Nom du profil à passer à Xcode : ${NOM_PROFIL}`);
}

const action = { creer }[process.argv[2]];
if (!action) { console.error('Usage : node scripts/apple-signature.mjs creer'); process.exit(1); }
action(jeton(reglages())).catch((e) => { console.error(e.message); process.exit(1); });
