import { messagesAvant } from './pagination-fil';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Message } from '@presta/types';
import { nomClient, nouveauMessage } from '@presta/schemas';
import { supabase } from './supabase';
import { useSession } from './useSession';
import { useNomCanal } from './canal';
import { chargerReservations, type ReservationListee } from './reservations';
import { fcfa, t } from './langue';
import { memoireParCompte } from './memoire';

/** Une conversation client–prestataire, avec ce qu'il faut pour l'afficher. */
export type ConversationListee = {
  id: string;
  created_at: string;
  client_id: string;
  prestataire_id: string;
  prestataire: { nom_entreprise: string; profil_id: string } | null;
  client: { nom_complet: string | null } | null;
  categorie: string | null;
};

export type Fil = {
  conversation: ConversationListee;
  dernier: Message;
  /** Réservation du dernier message, quand c'est une carte de demande. */
  reservation: ReservationListee | null;
  nonLus: number;
};

const SELECTION_CONVERSATION =
  'id, created_at, client_id, prestataire_id, prestataire:prestataires(nom_entreprise, profil_id, categories(label)), client:profils!conversations_client_id_fkey(nom_complet)';

type ConversationBrute = Omit<ConversationListee, 'categorie' | 'prestataire'> & {
  prestataire: { nom_entreprise: string; profil_id: string; categories: { label: string } | null } | null;
};

function aplatir({ prestataire, ...reste }: ConversationBrute): ConversationListee {
  return {
    ...reste,
    prestataire: prestataire ? { nom_entreprise: prestataire.nom_entreprise, profil_id: prestataire.profil_id } : null,
    categorie: prestataire?.categories?.label ? t(prestataire.categories.label) : null,
  };
}

/**
 * Textes écrits par le serveur dans un fil (devis, réponse à un devis), en
 * français : redits dans la langue de l'interface, montant compris. Les
 * messages des personnes restent tels quels.
 */
export function texteMessage(contenu: string): string {
  const montant = (texte: string) => fcfa(Number(texte.replace(/\D/g, '')));
  const reponse = contenu.match(/^Devis de (.+) FCFA (accepté|refusé)\.$/);
  if (reponse) {
    return reponse[2] === 'accepté'
      ? t('Devis de {prix} accepté.', { prix: montant(reponse[1]) })
      : t('Devis de {prix} refusé.', { prix: montant(reponse[1]) });
  }
  const devis = contenu.match(/^Devis : (.+) FCFA$/);
  if (devis) return t('Devis : {prix}', { prix: montant(devis[1]) });
  // Coordonnées retirées par le serveur avant toute réservation confirmée (09/10/2026).
  return contenu.replaceAll('[coordonnées masquées]', t('[coordonnées masquées]'));
}

export async function chargerConversation(id: string): Promise<ConversationListee | null> {
  const { data } = await supabase.from('conversations').select(SELECTION_CONVERSATION).eq('id', id).maybeSingle();
  return data ? aplatir(data as unknown as ConversationBrute) : null;
}

/**
 * Ouvre (ou retrouve) la conversation avec un prestataire, avant toute
 * réservation. Renvoie son identifiant, ou un message d'erreur.
 */
export async function ouvrirConversation(prestataireId: string): Promise<{ id: string } | { erreur: string }> {
  const { data, error } = await supabase.rpc('ouvrir_conversation', { prestataire: prestataireId });
  if (!error && data) return { id: data };
  if (error?.hint === 'trop_de_conversations') {
    return { erreur: t('Vous avez ouvert beaucoup de conversations aujourd’hui. Réessayez demain.') };
  }
  if (error?.hint === 'prestataire_indisponible' || error?.hint === 'bloque') return { erreur: t('Ce prestataire n’est pas joignable.') };
  return { erreur: t('Conversation indisponible. Vérifiez votre connexion.') };
}

/** Le fil d'une réservation : sa conversation. */
export async function conversationDeReservation(reservationId: string): Promise<string | null> {
  const { data } = await supabase.from('reservations').select('conversation_id').eq('id', reservationId).maybeSingle();
  return data?.conversation_id ?? null;
}

/**
 * Nom de l'interlocuteur : l'entreprise pour le client, le client pour le
 * prestataire.
 */
export function interlocuteur(
  r: Pick<ReservationListee, 'prestataire' | 'client' | 'client_id'> | Pick<ConversationListee, 'prestataire' | 'client' | 'client_id'>,
  uid: string | undefined,
) {
  const jeSuisPrestataire = r.prestataire?.profil_id === uid;
  return jeSuisPrestataire ? nomClient(r.client?.nom_complet, r.client_id, t('Client')) : r.prestataire?.nom_entreprise ?? t('Prestataire');
}

/**
 * Écoute les conversations de la personne : un message écrit ou lu y remonte
 * l'activité. Deux filtres, un par rôle — client et titulaire de la fiche —,
 * pour ne recevoir que ce qui la concerne. Les rafales sont regroupées.
 */
function ecouterMesConversations(nomCanal: string, uid: string, rappel: () => void) {
  let minuterie: ReturnType<typeof setTimeout> | null = null;
  const regrouper = () => {
    if (minuterie) clearTimeout(minuterie);
    minuterie = setTimeout(rappel, 300);
  };
  const canal = supabase
    .channel(nomCanal)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'conversations', filter: `client_id=eq.${uid}` }, regrouper)
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'conversations', filter: `prestataire_profil_id=eq.${uid}` },
      regrouper,
    )
    .subscribe();
  return () => {
    if (minuterie) clearTimeout(minuterie);
    supabase.removeChannel(canal);
  };
}

/** Messages non lus qui me sont adressés, tenus à jour en temps réel. */
export function useNonLus() {
  const { session } = useSession();
  const uid = session?.user.id;
  const [nonLus, setNonLus] = useState(0);
  const nomCanal = useNomCanal('non-lus');

  useEffect(() => {
    if (!uid) {
      setNonLus(0);
      return;
    }
    const compter = () =>
      supabase.rpc('nombre_non_lus').then(({ data, error }) => {
        if (!error) setNonLus(data ?? 0);
      });
    compter();
    return ecouterMesConversations(nomCanal, uid, compter);
  }, [uid, nomCanal]);

  return nonLus;
}

const PAGE_FILS = 30;

type ResumeConversation = {
  id: string;
  created_at: string;
  client_id: string;
  prestataire_id: string;
  prestataire_nom: string;
  prestataire_profil_id: string;
  categorie: string | null;
  client_nom: string | null;
  dernier_message_at: string;
  dernier: unknown;
  non_lus: number;
};

async function lireFils(limite: number, avant?: string): Promise<Fil[] | null> {
  const { data, error } = await supabase.rpc('mes_conversations', { limite, ...(avant ? { avant } : {}) });
  if (error) return null;
  const lignes = (data ?? []) as ResumeConversation[];
  const demandes = lignes
    .map((l) => l.dernier as Message)
    .filter((m) => m.type === 'demande' && m.reservation_id)
    .map((m) => m.reservation_id as string);
  const parId = new Map((await chargerReservations(demandes)).map((r) => [r.id, r]));
  return lignes.map((l) => {
    const dernier = l.dernier as Message;
    return {
      conversation: {
        id: l.id,
        created_at: l.created_at,
        client_id: l.client_id,
        prestataire_id: l.prestataire_id,
        prestataire: { nom_entreprise: l.prestataire_nom, profil_id: l.prestataire_profil_id },
        client: { nom_complet: l.client_nom },
        categorie: l.categorie ? t(l.categorie) : null,
      },
      dernier,
      reservation: dernier.reservation_id ? parId.get(dernier.reservation_id) ?? null : null,
      nonLus: l.non_lus,
    };
  });
}

const memoireFils = memoireParCompte<Fil[]>();

/** Charge la liste dès la connexion : l'onglet Messages s'ouvre ensuite rempli. */
export function prechargerFils(compte: string) {
  void lireFils(PAGE_FILS).then((liste) => liste && memoireFils.garder(compte, liste));
}

/**
 * Liste des conversations, de la plus récemment active à la plus ancienne,
 * par pages. Une conversation ouverte sans message écrit n'y figure pas.
 * Le résumé (dernier message, non-lus) est calculé par le serveur.
 */
export function useFils() {
  const { session } = useSession();
  const uid = session?.user.id;
  const [fils, setFils] = useState<Fil[] | null>(() => memoireFils.lire(uid));
  const [erreur, setErreur] = useState(false);
  const [toutCharge, setToutCharge] = useState(false);
  const nomCanal = useNomCanal('fils');
  // Nombre de conversations affichées : un rechargement en temps réel garde
  // les pages déjà ouvertes.
  const affichees = useRef(PAGE_FILS);

  const recharger = useCallback(async () => {
    if (!uid) {
      setFils([]);
      return;
    }
    setErreur(false);
    const liste = await lireFils(Math.min(affichees.current, 100));
    if (!liste) return setErreur(true);
    memoireFils.garder(uid, liste);
    setFils(liste);
    setToutCharge(liste.length < affichees.current);
  }, [uid]);

  const plusAnciens = useCallback(async () => {
    if (!fils?.length || toutCharge) return;
    const suite = await lireFils(PAGE_FILS, fils[fils.length - 1].dernier.created_at);
    if (!suite) return;
    const deja = new Set(fils.map((f) => f.conversation.id));
    const liste = [...fils, ...suite.filter((f) => !deja.has(f.conversation.id))];
    affichees.current = liste.length;
    if (uid) memoireFils.garder(uid, liste);
    setFils(liste);
    setToutCharge(suite.length < PAGE_FILS);
  }, [fils, toutCharge, uid]);

  // Changement de compte : on repart de ce qu'on sait de ce compte-là.
  useEffect(() => {
    setFils(memoireFils.lire(uid));
  }, [uid]);

  useEffect(() => {
    recharger();
  }, [recharger]);

  useEffect(() => {
    if (!uid) return;
    return ecouterMesConversations(nomCanal, uid, recharger);
  }, [uid, recharger, nomCanal]);

  return { fils, erreur, recharger, plusAnciens };
}

const PAGE_MESSAGES = 50;

/**
 * Un fil : les 50 derniers messages, puis les précédents à la demande ;
 * temps réel, envoi, et accusé de lecture à l'ouverture.
 */
export function useFil(conversationId: string | null) {
  const { session } = useSession();
  const uid = session?.user.id;
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [toutCharge, setToutCharge] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [echec, setEchec] = useState(false);
  const [essai, setEssai] = useState(0);
  const nomCanal = useNomCanal('fil');

  const marquerLus = useCallback(async () => {
    if (!uid || !conversationId) return;
    await supabase
      .from('messages')
      .update({ lu_le: new Date().toISOString() })
      .eq('conversation_id', conversationId)
      .is('lu_le', null)
      .neq('auteur_id', uid);
  }, [conversationId, uid]);

  useEffect(() => {
    if (!conversationId) return;
    setMessages(null);
    setToutCharge(false);
    setEchec(false);
    supabase
      .from('messages')
      .select('*')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(PAGE_MESSAGES)
      .then(({ data, error }) => {
        if (error) return setEchec(true);
        const recus = (data ?? []) as Message[];
        setMessages(recus.reverse());
        setToutCharge(recus.length < PAGE_MESSAGES);
        marquerLus();
      });

    const canal = supabase
      .channel(nomCanal)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'messages', filter: `conversation_id=eq.${conversationId}` },
        (evenement) => {
          const recu = evenement.new as Message;
          setMessages((courants) => {
            const liste = courants ?? [];
            const i = liste.findIndex((m) => m.id === recu.id);
            // Un message plus ancien que ceux affichés (lu à l'ouverture) : ignoré.
            if (i === -1) return evenement.eventType === 'INSERT' ? [...liste, recu] : liste;
            const copie = [...liste];
            copie[i] = recu;
            return copie;
          });
          if (evenement.eventType === 'INSERT' && recu.auteur_id !== uid) marquerLus();
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(canal);
    };
  }, [conversationId, uid, marquerLus, nomCanal, essai]);

  /** Ajoute les 50 messages précédant le plus ancien affiché. */
  const plusAnciens = useCallback(async () => {
    if (!conversationId || !messages?.length || toutCharge || enCours) return;
    setEnCours(true);
    const { data } = await supabase
      .from('messages')
      .select('*')
      .eq('conversation_id', conversationId)
      .or(messagesAvant(messages[0]))
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .limit(PAGE_MESSAGES);
    setEnCours(false);
    const precedents = ((data ?? []) as Message[]).reverse();
    setMessages((courants) => {
      const deja = new Set((courants ?? []).map((m) => m.id));
      return [...precedents.filter((m) => !deja.has(m.id)), ...(courants ?? [])];
    });
    setToutCharge(precedents.length < PAGE_MESSAGES);
  }, [conversationId, messages, toutCharge, enCours]);

  const envoyer = useCallback(
    async (contenu: string) => {
      if (!conversationId) return t('Conversation en cours de chargement');
      const saisie = nouveauMessage.safeParse({ conversation_id: conversationId, contenu });
      if (!saisie.success) return t(saisie.error.issues[0].message);
      if (!uid) return t('Connectez-vous pour écrire');

      const { data, error } = await supabase
        .from('messages')
        .insert({ ...saisie.data, auteur_id: uid })
        .select()
        .single();
      if (error?.hint === 'bloque') return t('Vous ne pouvez plus écrire dans cette conversation.');
      if (error?.hint === 'trop_vite') return t('Vous envoyez beaucoup de messages à la suite. Patientez une minute, puis réessayez.');
      if (error) return t('Message non envoyé. Vérifiez votre connexion.');
      // Ajout immédiat, sans attendre l'écho du temps réel (dédoublonné par id).
      setMessages((courants) =>
        courants?.some((m) => m.id === data.id) ? courants : [...(courants ?? []), data as Message],
      );
      return null;
    },
    [conversationId, uid],
  );

  const recharger = useCallback(() => setEssai((n) => n + 1), []);

  return { messages, envoyer, uid, plusAnciens, toutCharge, enCours, echec, recharger };
}
