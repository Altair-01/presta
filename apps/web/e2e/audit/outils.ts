import { codeTotp } from '../totp';
import { createHmac } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { execSync } from 'node:child_process';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

type Base = { url: string; anon: string; service: string; secret: string };
let memoire: Base | null = null;

/**
 * Base locale (refuse tout autre hôte), avec le secret des jetons pour en forger.
 * Lue une fois par processus : `supabase status` coûte ~180 ms par appel.
 */
export function base(): Base {
  return (memoire ??= lireBase());
}

function lireBase(): Base {
  const env = Object.fromEntries(
    execSync('supabase status -o env', { cwd: join(__dirname, '../../../..'), encoding: 'utf8' })
      .split('\n')
      .filter((l) => /^[A-Z_]+=/.test(l))
      .map((l) => {
        const i = l.indexOf('=');
        return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, '')];
      }),
  );
  if (!String(env.API_URL).startsWith('http://127.0.0.1')) throw new Error('Audit : base locale uniquement');
  return { url: env.API_URL as string, anon: env.ANON_KEY as string, service: env.SERVICE_ROLE_KEY as string, secret: env.JWT_SECRET as string };
}

export type Compte = { id: string; email: string; motDePasse: string; totp?: string };
export type CleCompte =
  | 'clientA' | 'clientB' | 'prestaA' | 'prestaB' | 'prestaN' | 'suspendu' | 'bloque'
  | 'super' | 'admin' | 'moderation' | 'support' | 'finance' | 'operations';

export type DonneesAudit = {
  suffixe: string;
  comptes: Record<CleCompte, Compte>;
  fiches: { A: string; B: string; N: string };
  /** AA : client A chez A, en attente ; BB : client B chez B, confirmée ; AB : client A chez B, terminée ; SA : le compte suspendu chez A. */
  reservations: { AA: string; BB: string; AB: string; SA: string };
  conversations: { AA: string; BB: string; AB: string; SA: string };
  messageAA: string;
  pieces: { messageAA: string; verificationN: string };
  avisAB: string;
  litigeAB: string;
  propositionAA: string;
};

const FICHIER = join(__dirname, '.audit.json');
export const ecrire = (d: DonneesAudit) => writeFileSync(FICHIER, JSON.stringify(d, null, 1));
export const lire = (): DonneesAudit => JSON.parse(readFileSync(FICHIER, 'utf8'));
export const effacer = () => existsSync(FICHIER) && rmSync(FICHIER);

export function service(): SupabaseClient {
  const b = base();
  return createClient(b.url, b.service, { auth: { persistSession: false, autoRefreshToken: false } });
}

export function anonyme(): SupabaseClient {
  const b = base();
  return createClient(b.url, b.anon, { auth: { persistSession: false, autoRefreshToken: false } });
}

/** Un client Supabase connecté avec les droits de ce compte (comme l'application). */
export async function connecte(compte: Compte) {
  const client = anonyme();
  const { data, error } = await client.auth.signInWithPassword({ email: compte.email, password: compte.motDePasse });
  if (error || !data.session) throw new Error(`Connexion impossible (${compte.email}) : ${error?.message}`);
  // Équipe : second facteur (ANO-010), sans lequel la base ne donne aucune permission.
  if (compte.totp) {
    const { data: f } = await client.auth.mfa.listFactors();
    const id = f?.totp.find((x) => x.status === 'verified')?.id;
    const { data: v, error: e } = await client.auth.mfa.challengeAndVerify({ factorId: id!, code: codeTotp(compte.totp) });
    if (e || !v) throw new Error(`Second facteur refusé (${compte.email}) : ${e?.message}`);
    const { data: s } = await client.auth.getSession();
    return { client, session: s.session! };
  }
  return { client, session: data.session };
}

const b64 = (o: unknown) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');

/** Jeton signé avec le secret LOCAL : pour tester l'expiration, le rôle, la signature. */
export function jeton(charge: Record<string, unknown>, secret = base().secret, alg = 'HS256') {
  const tete = b64({ alg, typ: 'JWT' });
  const corps = b64(charge);
  if (alg === 'none') return `${tete}.${corps}.`;
  const signature = createHmac('sha256', secret).update(`${tete}.${corps}`).digest('base64url');
  return `${tete}.${corps}.${signature}`;
}

/** Appel brut à l'API REST de la base (PostgREST), avec ou sans jeton. */
export async function rest(chemin: string, options: { jeton?: string; methode?: string; corps?: unknown; entetes?: Record<string, string> } = {}) {
  const b = base();
  const r = await fetch(`${b.url}/rest/v1/${chemin}`, {
    method: options.methode ?? 'GET',
    headers: {
      apikey: b.anon,
      'Content-Type': 'application/json',
      ...(options.jeton ? { Authorization: `Bearer ${options.jeton}` } : {}),
      ...options.entetes,
    },
    body: options.corps === undefined ? undefined : typeof options.corps === 'string' ? options.corps : JSON.stringify(options.corps),
  });
  const texte = await r.text();
  let json: unknown = null;
  try {
    json = texte ? JSON.parse(texte) : null;
  } catch {
    json = texte;
  }
  return { statut: r.status, json, texte, entetes: r.headers };
}

/** Appel d'une fonction de la base exposée par l'API (RPC). */
export const rpc = (fonction: string, args: Record<string, unknown>, jetonAcces?: string) =>
  rest(`rpc/${fonction}`, { methode: 'POST', corps: args, jeton: jetonAcces });

/** Date ISO à J+n (jour seul). */
export const jour = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

/** Une petite image PNG valide (1×1). */
export const PNG = Uint8Array.from(
  atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='),
  (c) => c.charCodeAt(0),
);

/**
 * Après la connexion d'un membre de l'équipe dans le navigateur : le code du
 * second facteur, si l'on est entré dans l'administration (ANO-010).
 */
export async function codeSiDemande(page: import('@playwright/test').Page, compte: Compte) {
  if (!compte.totp || !new URL(page.url()).pathname.startsWith('/admin')) return;
  const champ = page.getByLabel('Code à 6 chiffres');
  await champ.waitFor();
  await champ.fill(codeTotp(compte.totp));
  await page.getByRole('button', { name: 'Vérifier le code' }).click();
  await page.getByRole('heading', { name: 'Second facteur' }).waitFor({ state: 'detached' });
}

/**
 * Recule l'heure de connexion de la session du navigateur (base locale), puis la renouvelle
 * auprès de Supabase Auth et remet la session neuve dans les cookies : son jeton porte l'heure
 * reculée (`amr`), que le site lit pour la durée maximale et l'inactivité (PK-02, 27/10/2026).
 * Le renouvellement est fait ici, pas laissé au site : en CI, un jeton rendu « échu » dans le
 * cookie ne se renouvelait pas toujours.
 */
export async function vieillirConnexion(context: import('@playwright/test').BrowserContext, intervalle: string) {
  const cookies = (await context.cookies()).filter((c) => /^sb-.*-auth-token(\.\d+)?$/.test(c.name)).sort((a, b) => a.name.localeCompare(b.name));
  const valeur = cookies.map((c) => c.value).join('');
  const session = JSON.parse(valeur.startsWith('base64-') ? Buffer.from(valeur.slice(7), 'base64url').toString() : decodeURIComponent(valeur)) as {
    access_token: string;
    refresh_token: string;
  };
  const { session_id } = JSON.parse(Buffer.from(session.access_token.split('.')[1], 'base64url').toString()) as { session_id: string };
  if (!/^[0-9a-f-]{36}$/.test(session_id) || !/^\d+ (days|hours)$/.test(intervalle)) throw new Error('valeur inattendue');
  execSync(
    `docker exec supabase_db_presta psql -U postgres -c "update auth.mfa_amr_claims set created_at = now() - interval '${intervalle}', updated_at = now() - interval '${intervalle}' where session_id = '${session_id}'"`,
  );
  const { data, error } = await anonyme().auth.refreshSession({ refresh_token: session.refresh_token });
  if (error || !data.session) throw error ?? new Error('renouvellement impossible');
  const neuve = 'base64-' + Buffer.from(JSON.stringify(data.session)).toString('base64url');
  await context.clearCookies({ name: /^sb-.*-auth-token(\.\d+)?$/ });
  const nom = cookies[0].name.replace(/\.\d+$/, '');
  const morceaux = neuve.match(/.{1,3180}/g)!;
  await context.addCookies(morceaux.map((value, i) => ({ ...cookies[0], name: morceaux.length > 1 ? `${nom}.${i}` : nom, value })));
}
