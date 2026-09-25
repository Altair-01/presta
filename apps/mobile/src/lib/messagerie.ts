import { useCallback, useEffect, useState } from 'react';
import type { Message } from '@presta/types';
import { nouveauMessage } from '@presta/schemas';
import { supabase } from './supabase';
import { useSession } from './useSession';
import { useNomCanal } from './canal';
import { useMesReservations, type ReservationListee } from './reservations';
import { t } from './langue';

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
  if (error?.hint === 'prestataire_indisponible') return { erreur: t('Ce prestataire n’est pas joignable.') };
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
  r: Pick<ReservationListee, 'prestataire' | 'client'> | Pick<ConversationListee, 'prestataire' | 'client'>,
  uid: string | undefined,
) {
  const jeSuisPrestataire = r.prestataire?.profil_id === uid;
  return jeSuisPrestataire ? r.client?.nom_complet ?? t('Client') : r.prestataire?.nom_entreprise ?? t('Prestataire');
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
      supabase
        .from('messages')
        .select('id', { count: 'exact', head: true })
        .is('lu_le', null)
        .neq('auteur_id', uid)
        .then(({ count }) => setNonLus(count ?? 0));

    compter();
    const canal = supabase
      .channel(nomCanal)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, compter)
      .subscribe();
    return () => {
      supabase.removeChannel(canal);
    };
  }, [uid, nomCanal]);

  return nonLus;
}

/**
 * Liste des conversations, de la plus récemment active à la plus ancienne.
 * Une conversation ouverte sans message écrit n'y figure pas.
 */
export function useFils() {
  const { session } = useSession();
  const uid = session?.user.id;
  const { reservations, erreur, recharger } = useMesReservations();
  const [fils, setFils] = useState<Fil[] | null>(null);
  const nomCanal = useNomCanal('fils');

  const construire = useCallback(async () => {
    if (!reservations) return;
    const { data: brutes } = await supabase.from('conversations').select(SELECTION_CONVERSATION);
    const conversations = ((brutes ?? []) as unknown as ConversationBrute[]).map(aplatir);
    if (conversations.length === 0) {
      setFils([]);
      return;
    }
    const { data } = await supabase
      .from('messages')
      .select('*')
      .in(
        'conversation_id',
        conversations.map((c) => c.id),
      )
      .order('created_at', { ascending: false });

    const messages = (data ?? []) as Message[];
    const parId = new Map(reservations.map((r) => [r.id, r]));
    const resultat: Fil[] = [];
    for (const conversation of conversations) {
      const duFil = messages.filter((m) => m.conversation_id === conversation.id);
      if (!duFil[0]) continue;
      resultat.push({
        conversation,
        dernier: duFil[0],
        reservation: duFil[0].reservation_id ? parId.get(duFil[0].reservation_id) ?? null : null,
        nonLus: duFil.filter((m) => m.lu_le === null && m.auteur_id !== uid).length,
      });
    }
    resultat.sort((a, b) => b.dernier.created_at.localeCompare(a.dernier.created_at));
    setFils(resultat);
  }, [reservations, uid]);

  useEffect(() => {
    construire();
  }, [construire]);

  useEffect(() => {
    if (!uid) return;
    const canal = supabase
      .channel(nomCanal)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, () => construire())
      .subscribe();
    return () => {
      supabase.removeChannel(canal);
    };
  }, [uid, construire, nomCanal]);

  return { fils, erreur, recharger };
}

/** Un fil : messages en temps réel, envoi, et accusé de lecture à l'ouverture. */
export function useFil(conversationId: string | null) {
  const { session } = useSession();
  const uid = session?.user.id;
  const [messages, setMessages] = useState<Message[] | null>(null);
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
    supabase
      .from('messages')
      .select('*')
      .eq('conversation_id', conversationId)
      .order('created_at')
      .then(({ data }) => {
        setMessages((data ?? []) as Message[]);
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
            if (i === -1) return [...liste, recu];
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
  }, [conversationId, uid, marquerLus, nomCanal]);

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
      if (error) return t('Message non envoyé. Vérifiez votre connexion.');
      // Ajout immédiat, sans attendre l'écho du temps réel (dédoublonné par id).
      setMessages((courants) =>
        courants?.some((m) => m.id === data.id) ? courants : [...(courants ?? []), data as Message],
      );
      return null;
    },
    [conversationId, uid],
  );

  return { messages, envoyer, uid };
}
