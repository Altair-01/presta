import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import Constants from 'expo-constants';
import {
  ajouterNote,
  noteDefinitive,
  notesDuCompte,
  type AnnonceAffichee,
  type EvenementAnnonce,
  type NoteAnnonce,
} from '@presta/schemas';
import { supabase } from './supabase';
import { useSession } from './useSession';

/** Numéro de build, gardé avec la première présentation (une build ancienne n'appelle rien). */
function build(): string | null {
  const n = Platform.OS === 'ios' ? Constants.expoConfig?.ios?.buildNumber : Constants.expoConfig?.android?.versionCode;
  return n === undefined || n === null ? null : String(n).slice(0, 20);
}

async function noter(note: NoteAnnonce): Promise<'ok' | 'definitive' | 'reessayer'> {
  try {
    const { error } = await supabase.rpc('noter_annonce_conditions', {
      v: note.version,
      evenement: note.evenement,
      canal: 'application',
      // Le serveur refuse une note qui ne vient pas du compte de la session.
      pour: note.profil,
      build: build() ?? undefined,
    });
    if (!error) return 'ok';
    return noteDefinitive(error) ? 'definitive' : 'reessayer';
  } catch {
    return 'reessayer';
  }
}

type Lue = { profil: string; annonce: AnnonceAffichee | null };

/**
 * Annonce d'une nouvelle version des textes pour le compte connecté (06/11/2026,
 * docs/legal/annonce-0.5.md). `presenter()` la note « présentée » — à n'appeler que lorsque la
 * carte est réellement à l'écran (`AnnonceConditions` s'en charge) —, `fermer()` la note
 * « fermée » et la retire. Aucune des deux n'est une acceptation.
 *
 * Changement de compte : chaque lecture porte une génération, et une réponse arrivée après un
 * changement de compte, une déconnexion ou une lecture plus récente est ignorée ; l'annonce
 * affichée est toujours celle du compte courant. Les notes portent leur compte : celles d'un
 * autre compte sont retirées, jamais envoyées sous la session suivante.
 * Hors ligne, les notes attendent en mémoire et repartent au retour au premier plan.
 */
export function useAnnonceConditions() {
  const { session } = useSession();
  const uid = session?.user.id ?? null;
  const [lue, setLue] = useState<Lue | null>(null);
  const [presentee, setPresentee] = useState<string | null>(null);
  const attente = useRef<NoteAnnonce[]>([]);
  const compte = useRef<string | null>(uid);
  const generation = useRef(0);
  const envoiEnCours = useRef(false);

  const vider = useCallback(async () => {
    if (envoiEnCours.current) return;
    envoiEnCours.current = true;
    try {
      attente.current = notesDuCompte(attente.current, compte.current);
      for (const note of attente.current) {
        // Le compte a changé pendant l'envoi : la suite n'est plus à lui.
        if (note.profil !== compte.current) break;
        if ((await noter(note)) === 'reessayer') break;
        attente.current = attente.current.filter((n) => n !== note);
      }
    } finally {
      envoiEnCours.current = false;
    }
  }, []);

  const envoyer = useCallback(
    (version: string, evenement: EvenementAnnonce) => {
      const profil = compte.current;
      if (!profil) return;
      attente.current = ajouterNote(attente.current, { profil, version, evenement });
      void vider();
    },
    [vider],
  );

  const charger = useCallback(async () => {
    const g = ++generation.current;
    const profil = compte.current;
    if (!profil) return setLue(null);
    const { data, error } = await supabase.rpc('mon_annonce_conditions');
    // Réponse périmée : un autre compte, une déconnexion ou une lecture plus récente.
    if (g !== generation.current || profil !== compte.current) return;
    // Une lecture ratée ne retire pas une annonce déjà affichée.
    if (error) return;
    const a = data?.[0];
    // Fermée sur cet appareil mais pas encore notée (hors ligne) : elle ne revient pas.
    const fermeeIci = a && attente.current.some((n) => n.profil === profil && n.version === a.version && n.evenement === 'fermee');
    setLue({
      profil,
      annonce:
        a && !fermeeIci
          ? { version: a.version, titre_fr: a.titre_fr, titre_en: a.titre_en, corps_fr: a.corps_fr, corps_en: a.corps_en, date_effet: a.date_effet }
          : null,
    });
  }, []);

  useEffect(() => {
    // Nouveau compte (ou déconnexion) : rien de l'ancien ne survit, lectures en vol comprises.
    compte.current = uid;
    generation.current += 1;
    attente.current = notesDuCompte(attente.current, uid);
    setLue(null);
    setPresentee(null);
    void charger();
    const suivi = AppState.addEventListener('change', (etat) => {
      if (etat !== 'active') return;
      void vider().then(charger);
    });
    return () => {
      suivi.remove();
      generation.current += 1;
    };
  }, [uid, charger, vider]);

  // Jamais l'annonce d'un autre compte, même pendant le rendu qui suit un changement.
  const annonce = lue && lue.profil === uid ? lue.annonce : null;

  const presenter = useCallback(() => {
    if (!annonce || presentee === annonce.version) return;
    setPresentee(annonce.version);
    envoyer(annonce.version, 'presentee');
  }, [annonce, presentee, envoyer]);

  const fermer = useCallback(() => {
    if (!annonce) return;
    envoyer(annonce.version, 'fermee');
    setLue((l) => (l ? { ...l, annonce: null } : l));
  }, [annonce, envoyer]);

  return { annonce, aPresenter: !!annonce && presentee !== annonce.version, presenter, fermer };
}
