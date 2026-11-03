import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import type { Profil } from '@presta/types';
import { codeSms, nomComplet, profilPersonnel, telephonePortable, type ProfilPersonnel } from '@presta/schemas';
import { supabase } from './supabase';
import { useSession } from './useSession';
import { t } from './langue';

const profilInconnu = { profil: null, erreur: false };
let profilConnu: { compte: string; profil: Profil | null; erreur: boolean } | null = null;
let numeroProfil = 0;
let profilEnCours: string | null = null;
const ecouteursProfil = new Set<() => void>();
const suivreProfil = (ecouter: () => void) => {
  ecouteursProfil.add(ecouter);
  return () => { ecouteursProfil.delete(ecouter); };
};

/** Le profil est lu dès la connexion, avant la première ouverture de son onglet. */
export function prechargerProfil(compte: string, forcer = false) {
  if (profilEnCours === compte && !forcer) return;
  const numero = ++numeroProfil;
  profilEnCours = compte;
  const publier = (profil: Profil | null, erreur: boolean) => {
    profilConnu = { compte, profil, erreur };
    ecouteursProfil.forEach((ecouter) => ecouter());
  };
  const echouer = () => {
    if (numero !== numeroProfil) return;
    profilEnCours = null;
    publier(profilConnu?.compte === compte ? profilConnu.profil : null, true);
  };
  if (profilConnu?.compte === compte && profilConnu.erreur) publier(profilConnu.profil, false);
  void supabase.from('profils').select('*').eq('id', compte).single().then(({ data, error }) => {
    if (numero !== numeroProfil) return;
    if (error || !data) return echouer();
    profilEnCours = null;
    publier(data as Profil, false);
  }, echouer);
}

/** Aucun profil privé n'est gardé après déconnexion ; une ancienne réponse est ignorée. */
export function viderProfil() {
  numeroProfil += 1;
  profilEnCours = null;
  const existait = profilConnu !== null;
  profilConnu = null;
  if (existait) ecouteursProfil.forEach((ecouter) => ecouter());
}

export function useProfil() {
  const { session } = useSession();
  const uid = session?.user.id;
  const lireProfil = useCallback(() => uid && profilConnu?.compte === uid ? profilConnu : profilInconnu, [uid]);
  const { profil, erreur } = useSyncExternalStore(suivreProfil, lireProfil, lireProfil);

  const recharger = useCallback(() => {
    if (!uid) return viderProfil();
    // Après une modification, même une lecture déjà lancée est périmée.
    prechargerProfil(uid, true);
  }, [uid]);

  useEffect(() => {
    if (uid) prechargerProfil(uid);
    else viderProfil();
  }, [uid]);

  return { session, profil, erreur, uid, recharger };
}

/**
 * Le changement de numéro par SMS est-il proposé ? Paramètre `compte.sms_actif`, réglé par le
 * Super Admin une fois un fournisseur SMS actif dans Supabase. `null` tant que ce n'est pas lu.
 */
export function useSmsActif() {
  const [actif, setActif] = useState<boolean | null>(null);
  useEffect(() => {
    supabase
      .rpc('parametre_entier', { cle: 'compte.sms_actif', defaut: 0 })
      .then(({ data }) => setActif(data === 1));
  }, []);
  return actif;
}

/** Coordonnées privées : le numéro et s'il a été vérifié par code SMS. */
export function useCoordonnees(uid: string | undefined) {
  const [contact, setContact] = useState<{ telephone: string | null; verifie: boolean } | null | undefined>(undefined);
  const recharger = useCallback(() => {
    if (!uid) return setContact(null);
    supabase
      .from('profils_contact')
      .select('telephone, telephone_verifie_le')
      .eq('profil_id', uid)
      .maybeSingle()
      .then(({ data, error }) =>
        setContact(error ? null : data ? { telephone: data.telephone, verifie: !!data.telephone_verifie_le } : { telephone: null, verifie: false }),
      );
  }, [uid]);
  useEffect(recharger, [recharger]);
  return { contact, recharger };
}

/**
 * Change le nom affiché aux autres (conversations, avis, demandes). Seul le
 * nom se modifie ainsi : le rôle et le statut du compte restent à l'équipe.
 * Renvoie un message d'erreur lisible, ou null.
 */
export async function changerNom(uid: string, saisi: string): Promise<string | null> {
  const nom = nomComplet.safeParse(saisi);
  if (!nom.success) return t(nom.error.issues[0].message);
  const { error } = await supabase.from('profils').update({ nom_complet: nom.data }).eq('id', uid);
  return error ? t('Nom non enregistré. Vérifiez votre connexion, puis réessayez.') : null;
}

/**
 * Enregistre les champs modifiés du profil, et eux seuls (aucun champ réécrit en silence). La
 * base recompose le nom complet et refait les contrôles. Renvoie l'erreur à afficher, ou null.
 */
export async function enregistrerProfil(
  uid: string,
  saisie: Record<keyof ProfilPersonnel, string>,
  initial: Partial<Record<keyof ProfilPersonnel, string | null>>,
): Promise<{ erreur: string; champ?: keyof ProfilPersonnel } | null> {
  const lu = profilPersonnel.safeParse(saisie);
  if (!lu.success) {
    const probleme = lu.error.issues[0];
    return { erreur: t(probleme.message), champ: probleme.path[0] as keyof ProfilPersonnel };
  }
  const changes: Partial<ProfilPersonnel> = Object.fromEntries(
    Object.entries(lu.data).filter(([cle, valeur]) => (initial[cle as keyof ProfilPersonnel] || null) !== valeur),
  );
  if (!Object.keys(changes).length) return null;
  const { error } = await supabase.from('profils').update(changes).eq('id', uid);
  return error ? { erreur: t('Profil non enregistré. Vérifiez votre connexion, puis réessayez.') } : null;
}

/**
 * Changement de numéro par le mécanisme officiel de Supabase Auth : un code part par SMS au
 * nouveau numéro (fournisseur configuré dans Supabase), et le numéro n'est enregistré — et
 * marqué vérifié — qu'une fois ce code validé par le serveur. Unicité, expiration et limites
 * d'envoi sont tenues par Supabase Auth.
 */
export async function envoyerCodeTelephone(numero: string): Promise<string | null> {
  const { error } = await supabase.auth.updateUser({ phone: numero });
  if (!error) return null;
  if (error.code === 'phone_exists') return t('Ce numéro est déjà utilisé par un autre compte.');
  if (error.code === 'over_sms_send_rate_limit' || error.status === 429)
    return t('Trop de codes demandés. Patientez quelques minutes avant de réessayer.');
  if (error.code === 'sms_send_failed' || error.code === 'phone_provider_disabled')
    return t('L’envoi de SMS n’est pas encore disponible. Réessayez plus tard ou écrivez-nous.');
  if (error.code === 'validation_failed') return t('Numéro de portable invalide');
  return t('Code non envoyé. Vérifiez votre connexion, puis réessayez.');
}

export async function verifierCodeTelephone(numero: string, code: string): Promise<string | null> {
  const lu = codeSms.safeParse(code);
  if (!lu.success) return t(lu.error.issues[0].message);
  const { error } = await supabase.auth.verifyOtp({ phone: numero, token: lu.data, type: 'phone_change' });
  if (!error) return null;
  if (error.code === 'otp_expired') return t('Ce code a expiré ou n’est pas le bon. Demandez-en un nouveau.');
  if (error.status === 429) return t('Trop d’essais. Patientez quelques minutes avant de réessayer.');
  return t('Code non reconnu. Vérifiez-le, puis réessayez.');
}

/**
 * Déclare son numéro de portable, sans code SMS (aucun fournisseur actif) : le numéro est
 * enregistré « non vérifié ». La base le veut bien formé et unique (un compte par numéro).
 */
export async function declarerTelephone(uid: string, numero: string): Promise<string | null> {
  const lu = telephonePortable.safeParse(numero);
  if (!lu.success) return t(lu.error.issues[0].message);
  const { error } = await supabase.from('profils_contact').upsert({ profil_id: uid, telephone: lu.data });
  if (!error) return null;
  if (error.code === '23505') return t('Ce numéro est déjà utilisé par un autre compte.');
  if (error.code === '23514') return t('Numéro de portable invalide');
  return t('Numéro non enregistré. Vérifiez votre connexion, puis réessayez.');
}

/**
 * Connexion par numéro et mot de passe : la fonction serveur `connexion-telephone` retrouve le
 * compte et laisse Supabase Auth contrôler le mot de passe ; la session revient ici.
 */
export async function connexionParTelephone(
  telephone: string,
  motDePasse: string,
  captcha: string | undefined,
): Promise<'ok' | 'identifiants' | 'captcha' | 'patienter' | 'erreur'> {
  const { data, error } = await supabase.functions.invoke('connexion-telephone', {
    body: { telephone, mot_de_passe: motDePasse, captcha },
  });
  if (error) {
    const corps = await (error.context as Response | undefined)?.json?.().catch(() => null);
    const code = corps?.erreur;
    return code === 'identifiants' || code === 'captcha' || code === 'patienter' ? code : 'erreur';
  }
  if (!data?.access_token || !data?.refresh_token) return 'erreur';
  const { error: eSession } = await supabase.auth.setSession({ access_token: data.access_token, refresh_token: data.refresh_token });
  return eSession ? 'erreur' : 'ok';
}

/** Demandes sur ses données (accès, export…), traitées par l'équipe. */
export type DemandeDonnees = { id: string; type: string; statut: string; creee_le: string; echeance: string; reponse: string | null };

export function useMesDemandesDonnees() {
  const [demandes, setDemandes] = useState<DemandeDonnees[] | null>(null);
  const recharger = useCallback(() => {
    supabase.rpc('mes_demandes_donnees').then(({ data }) => setDemandes((data ?? []) as DemandeDonnees[]));
  }, []);
  useEffect(recharger, [recharger]);
  return { demandes, recharger };
}

export async function demanderMesDonnees(type: 'acces' | 'export' | 'rectification' | 'opposition'): Promise<string | null> {
  const { error } = await supabase.rpc('demander_mes_donnees', { type });
  return error ? t('Demande non envoyée. Vérifiez votre connexion, puis réessayez.') : null;
}
