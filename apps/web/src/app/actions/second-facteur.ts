'use server';
import { supabaseServeur } from '@/lib/supabase/serveur';

/**
 * Second facteur de l'équipe (ANO-010) : un code TOTP d'une application
 * d'authentification. Tout passe par le serveur, qui tient la session en
 * cookies HttpOnly : une fois le code vérifié, la session est relevée au
 * niveau aal2 et les cookies réécrits.
 */

export type NouveauFacteur = { id: string; qr: string; secret: string };

/**
 * Prépare l'inscription d'un facteur : QR code et clé à saisir à la main.
 * Une inscription laissée en route (facteur non vérifié) est d'abord retirée.
 */
export async function preparerFacteur(): Promise<NouveauFacteur | null> {
  const supabase = await supabaseServeur();
  const { data: facteurs } = await supabase.auth.mfa.listFactors();
  for (const f of facteurs?.all ?? []) {
    if (f.factor_type === 'totp' && f.status !== 'verified') await supabase.auth.mfa.unenroll({ factorId: f.id });
  }
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', issuer: 'Presta Konnect', friendlyName: 'Presta Konnect' });
  if (error || !data) return null;
  return { id: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
}

/**
 * Vérifie un code. `facteur` : celui qu'on vient d'inscrire ; sinon, le
 * facteur déjà vérifié du compte.
 */
export async function validerFacteur(code: string, facteur?: string): Promise<'ok' | 'code' | 'erreur'> {
  if (typeof code !== 'string' || !/^\d{6}$/.test(code.trim())) return 'code';
  const supabase = await supabaseServeur();
  let id = typeof facteur === 'string' ? facteur : null;
  if (!id) {
    const { data } = await supabase.auth.mfa.listFactors();
    id = data?.totp.find((f) => f.status === 'verified')?.id ?? null;
  }
  if (!id) return 'erreur';
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: id, code: code.trim() });
  if (!error) return 'ok';
  return error.code === 'mfa_verification_failed' || error.status === 422 ? 'code' : 'erreur';
}
