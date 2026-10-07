import { createHmac } from 'node:crypto';

/** Code TOTP (RFC 6238 : HMAC-SHA1, 30 s, 6 chiffres) du second facteur des comptes d'équipe de test. */
export function codeTotp(secret: string, decalage = 0): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const c of secret.replace(/=+$/, '').toUpperCase()) bits += alphabet.indexOf(c).toString(2).padStart(5, '0');
  const cle = Buffer.from(bits.match(/.{8}/g)!.map((o) => parseInt(o, 2)));
  const compteur = Buffer.alloc(8);
  compteur.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000) + decalage));
  const h = createHmac('sha1', cle).update(compteur).digest();
  const o = h[h.length - 1] & 0xf;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, '0');
}

type ClientAuth = {
  auth: {
    mfa: {
      enroll(p: { factorType: 'totp'; friendlyName?: string }): Promise<{ data: { id: string; totp: { secret: string } } | null; error: unknown }>;
      challengeAndVerify(p: { factorId: string; code: string }): Promise<{ error: unknown }>;
    };
  };
};

/** Inscrit et vérifie un facteur TOTP pour le client connecté (session aal2). Renvoie le secret. */
export async function facteurEquipe(client: ClientAuth): Promise<string> {
  const { data, error } = await client.auth.mfa.enroll({ factorType: 'totp', friendlyName: `Test ${Date.now()}` });
  if (error || !data) throw error ?? new Error('enroll');
  const { error: e } = await client.auth.mfa.challengeAndVerify({ factorId: data.id, code: codeTotp(data.totp.secret) });
  if (e) throw e;
  return data.totp.secret;
}
