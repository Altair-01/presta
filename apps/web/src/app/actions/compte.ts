'use server';
import { headers } from 'next/headers';
import { createClient } from '@supabase/supabase-js';
import { codeSms, connexion, motDePasse, nouvelleAdresse, numeroInternational, telephonePortable } from '@presta/schemas';
import { supabaseServeur } from '@/lib/supabase/serveur';
import { destinationSure } from '@/lib/destination';

/**
 * Tout ce qui touche à la session passe par le serveur : c'est lui qui écrit
 * les cookies HttpOnly. Les actions serveur de Next vérifient l'origine des
 * requêtes (pas d'appel depuis un autre site).
 */

async function origine() {
  const h = await headers();
  const hote = h.get('x-forwarded-host') ?? h.get('host');
  const protocole = h.get('x-forwarded-proto') ?? (hote?.startsWith('localhost') ? 'http' : 'https');
  return `${protocole}://${hote}`;
}

/** Range en cookies la session obtenue par le navigateur à la connexion. */
export async function ouvrirSession(access_token: string, refresh_token: string): Promise<boolean> {
  if (typeof access_token !== 'string' || typeof refresh_token !== 'string') return false;
  const supabase = await supabaseServeur();
  const { error } = await supabase.auth.setSession({ access_token, refresh_token });
  return !error;
}

/** `local` : ce navigateur ; `global` : tous les appareils du compte. */
export async function fermerSession(portee: 'local' | 'global'): Promise<void> {
  const supabase = await supabaseServeur();
  await supabase.auth.signOut({ scope: portee === 'global' ? 'global' : 'local' });
}

/**
 * Lien de réinitialisation, en flux PKCE : le vérificateur reste dans un
 * cookie HttpOnly de ce navigateur, seul capable d'utiliser le lien. `retour` :
 * où aller une fois le mot de passe changé (la page d'où l'on venait).
 * `captcha` : le jeton Turnstile obtenu par la page (components/Captcha.tsx).
 */
export async function demanderReinitialisation(
  adresse: string,
  retour?: string,
  captcha?: string,
): Promise<'ok' | 'captcha' | 'erreur'> {
  const saisie = connexion.shape.email.safeParse(String(adresse ?? '').trim());
  if (!saisie.success) return 'erreur';
  const captchaToken = typeof captcha === 'string' && captcha.length <= 4096 ? captcha : undefined;
  const suite = `/nouveau-mot-de-passe?retour=${encodeURIComponent(destinationSure(retour))}`;
  const supabase = await supabaseServeur();
  const { error } = await supabase.auth.resetPasswordForEmail(saisie.data, {
    redirectTo: `${await origine()}/auth/callback?suite=${encodeURIComponent(suite)}`,
    captchaToken,
  });
  if (error?.code === 'captcha_failed') return 'captcha';
  // Trop de demandes : même réponse, pour ne rien dire de l'adresse.
  return !error || error.status === 429 ? 'ok' : 'erreur';
}

/**
 * Code de confirmation envoyé par e-mail. Le serveur l'exige pour changer le
 * mot de passe quand la session a plus de 24 h (réglage « Secure password
 * change ») : une session restée ouverte ne suffit pas.
 */
export async function envoyerCodeMotDePasse(): Promise<'ok' | 'patienter' | 'erreur'> {
  const supabase = await supabaseServeur();
  const { error } = await supabase.auth.reauthenticate();
  if (!error) return 'ok';
  return error.status === 429 ? 'patienter' : 'erreur';
}

/**
 * Nouveau mot de passe ; les autres appareils sont déconnectés. `code` : celui
 * reçu par e-mail, quand le serveur le demande (`code_requis`).
 */
export async function changerMotDePasse(
  valeur: string,
  code?: string,
): Promise<'ok' | 'invalide' | 'identique' | 'expire' | 'code_requis' | 'code_invalide'> {
  if (!motDePasse.safeParse(valeur).success) return 'invalide';
  const nonce = code?.replace(/\s/g, '');
  if (code !== undefined && !/^\d{6,10}$/.test(nonce!)) return 'code_invalide';
  const supabase = await supabaseServeur();
  const { error } = await supabase.auth.updateUser({ password: valeur, ...(nonce ? { nonce } : {}) });
  if (error) {
    if (error.code === 'reauthentication_needed') return 'code_requis';
    if (error.code === 'reauthentication_not_valid') return 'code_invalide';
    if (error.code === 'weak_password') return 'invalide';
    return error.code === 'same_password' || error.message.toLowerCase().includes('different') ? 'identique' : 'expire';
  }
  await supabase.auth.signOut({ scope: 'others' });
  return 'ok';
}

/**
 * Suppression du compte par la fonction serveur `supprimer-compte` (Supabase),
 * appelée avec le jeton de la session : elle ne peut viser que ce compte.
 */
export async function supprimerMonCompte(): Promise<'ok' | 'reservations_en_cours' | 'erreur'> {
  const supabase = await supabaseServeur();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!user || !session) return 'erreur';
  const r = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/supprimer-compte`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    },
    cache: 'no-store',
  });
  if (r.status === 409) return 'reservations_en_cours';
  if (!r.ok) return 'erreur';
  // La session n'existe plus côté Supabase : on efface les cookies.
  await supabase.auth.signOut({ scope: 'local' }).catch(() => {});
  return 'ok';
}

/**
 * Changer d'adresse e-mail (ANO-042), après le mot de passe actuel. Supabase
 * envoie un lien à l'ancienne adresse et un à la nouvelle. Les liens
 * reviennent sur le compte.
 */
export async function changerAdresse(
  email: string,
  motDePasseActuel: string,
  captchaToken?: string,
): Promise<'ok' | 'invalide' | 'identique' | 'mot_de_passe' | 'captcha' | 'prise' | 'patienter' | 'erreur'> {
  const saisie = nouvelleAdresse.safeParse({ email });
  if (!saisie.success) return 'invalide';
  const supabase = await supabaseServeur();
  const { data } = await supabase.auth.getUser();
  if (!data.user?.email) return 'erreur';
  if (data.user.email.toLowerCase() === saisie.data.email.toLowerCase()) return 'identique';
  if (typeof motDePasseActuel !== 'string' || !motDePasseActuel) return 'mot_de_passe';
  // Le mot de passe actuel d'abord : une session volée ne suffit pas à
  // détourner le compte. Supabase Auth valide le changement dès le premier lien
  // ouvert (constaté en local, v2.197), même avec « Secure email change ».
  const verification = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { error: eMdp } = await verification.auth.signInWithPassword({
    email: data.user.email,
    password: motDePasseActuel,
    options: { captchaToken },
  });
  if (eMdp) return eMdp.code === 'captcha_failed' ? 'captcha' : 'mot_de_passe';
  await verification.auth.signOut({ scope: 'local' });
  const { error } = await supabase.auth.updateUser(
    { email: saisie.data.email },
    { emailRedirectTo: `${await origine()}/auth/callback?suite=${encodeURIComponent('/compte?adresse=confirmee')}` },
  );
  if (!error) return 'ok';
  if (error.code === 'email_exists') return 'prise';
  if (error.code === 'over_email_send_rate_limit' || error.status === 429) return 'patienter';
  return 'erreur';
}

/**
 * Connexion par numéro et mot de passe (17/10/2026) : la fonction serveur `connexion-telephone`
 * retrouve le compte et laisse Supabase Auth contrôler mot de passe et CAPTCHA ; la session
 * revient ici et part en cookies HttpOnly. L'adresse e-mail du compte n'est jamais lue ici.
 */
export async function connexionParTelephone(
  numero: string,
  motDePasse: string,
  captcha?: string,
): Promise<'ok' | 'identifiants' | 'captcha' | 'patienter' | 'erreur'> {
  const telephone = telephonePortable.safeParse(typeof numero === 'string' ? numero : '');
  if (!telephone.success || typeof motDePasse !== 'string' || !motDePasse) return 'identifiants';
  const r = await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/functions/v1/connexion-telephone`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY! },
    body: JSON.stringify({
      telephone: telephone.data,
      mot_de_passe: motDePasse,
      captcha: typeof captcha === 'string' && captcha.length <= 4096 ? captcha : undefined,
    }),
    cache: 'no-store',
  }).catch(() => null);
  if (!r) return 'erreur';
  const corps = await r.json().catch(() => ({}));
  if (!r.ok) {
    return corps.erreur === 'identifiants' || corps.erreur === 'captcha' || corps.erreur === 'patienter' ? corps.erreur : 'erreur';
  }
  const supabase = await supabaseServeur();
  const { error } = await supabase.auth.setSession({ access_token: corps.access_token, refresh_token: corps.refresh_token });
  return error ? 'erreur' : 'ok';
}

/**
 * Déclarer son numéro sans code SMS (aucun fournisseur actif) : enregistré « non vérifié », avec
 * la session de la personne (RLS) ; la base le veut bien formé et unique.
 */
export async function declarerTelephone(numero: string): Promise<'ok' | 'invalide' | 'pris' | 'erreur'> {
  const lu = telephonePortable.safeParse(typeof numero === 'string' ? numero : '');
  if (!lu.success) return 'invalide';
  const supabase = await supabaseServeur();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return 'erreur';
  const { error } = await supabase.from('profils_contact').upsert({ profil_id: data.user.id, telephone: lu.data });
  if (!error) return 'ok';
  if (error.code === '23505') return 'pris';
  if (error.code === '23514') return 'invalide';
  return 'erreur';
}

export type ResultatTelephone = 'ok' | 'invalide' | 'pris' | 'patienter' | 'sms_indisponible' | 'code' | 'expire' | 'erreur';

/**
 * Changer de numéro (13/10/2026) : Supabase Auth envoie un code par SMS au nouveau numéro
 * (fournisseur configuré dans le projet) ; le numéro n'est enregistré, et marqué vérifié, qu'une
 * fois le code validé. Unicité, expiration et limites d'envoi sont tenues par Supabase Auth.
 */
export async function envoyerCodeTelephone(numero: string): Promise<ResultatTelephone> {
  const n = typeof numero === 'string' ? numeroInternational('+221', numero) : null;
  if (!n?.startsWith('+')) return 'invalide';
  const supabase = await supabaseServeur();
  const { error } = await supabase.auth.updateUser({ phone: n });
  if (!error) return 'ok';
  if (error.code === 'phone_exists') return 'pris';
  if (error.code === 'over_sms_send_rate_limit' || error.status === 429) return 'patienter';
  if (error.code === 'sms_send_failed' || error.code === 'phone_provider_disabled') return 'sms_indisponible';
  if (error.code === 'validation_failed') return 'invalide';
  return 'erreur';
}

export async function verifierCodeTelephone(numero: string, code: string): Promise<ResultatTelephone> {
  const n = typeof numero === 'string' ? numeroInternational('+221', numero) : null;
  const c = codeSms.safeParse(code);
  if (!n || !c.success) return 'code';
  const supabase = await supabaseServeur();
  const { error } = await supabase.auth.verifyOtp({ phone: n, token: c.data, type: 'phone_change' });
  if (!error) return 'ok';
  if (error.code === 'otp_expired') return 'expire';
  if (error.status === 429) return 'patienter';
  return 'code';
}
