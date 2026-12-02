'use client';
import { nomClient } from '@presta/schemas';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import type { User } from '@supabase/supabase-js';
import type { Message } from '@presta/types';
import { supabaseNavigateur } from '@/lib/supabase/client';
import { initiales } from '@/lib/outils';
import { natureDemande, momentDemande, SELECTION_RESERVATION, type ReservationListee, texteMessage } from '@/lib/reservations';
import { Chargement } from '@/components/Chargement';
import { ErreurChargement } from '@/components/ErreurChargement';
import { useOutils } from '@/components/Langue';
import { IllustrationVide } from '@/components/IllustrationVide';

type Conversation = {
  id: string;
  client_id: string;
  prestataire: { nom_entreprise: string; profil_id: string } | null;
  client: { nom_complet: string | null } | null;
};
type Fil = { conversation: Conversation; dernier: Message; reservation: ReservationListee | null; nonLus: number };
type Resume = {
  id: string;
  client_id: string;
  prestataire_nom: string;
  prestataire_profil_id: string;
  client_nom: string | null;
  dernier: unknown;
  non_lus: number;
};

const PAGE = 30;

/**
 * Liste des conversations. Seule à l'écran sur téléphone ; sur grand écran, colonne de gauche
 * de la messagerie (layout de /messages), à côté du fil ouvert (`actif`).
 */
export function ListeConversations({ moi, actif }: { moi: User; actif?: string | null }) {
  const o = useOutils();
  const { t } = o;
  const [fils, setFils] = useState<Fil[] | null>(null);
  const [toutCharge, setToutCharge] = useState(false);
  const [echec, setEchec] = useState(false);
  const affichees = useRef(PAGE);
  const supabase = supabaseNavigateur();

  // Le résumé (dernier message, non-lus) est calculé par le serveur ; seules
  // les cartes de demande demandent leur réservation.
  const lire = useCallback(
    async (limite: number, avant?: string): Promise<Fil[] | null> => {
      const { data, error } = await supabase.rpc('mes_conversations', { limite, ...(avant ? { avant } : {}) });
      if (error) return null;
      const lignes = (data ?? []) as Resume[];
      const ids = lignes.map((l) => l.dernier as Message).filter((m) => m.type === 'demande' && m.reservation_id).map((m) => m.reservation_id as string);
      const { data: reservations } = ids.length ? await supabase.from('reservations').select(SELECTION_RESERVATION).in('id', ids) : { data: [] };
      const parId = new Map(((reservations ?? []) as unknown as ReservationListee[]).map((r) => [r.id, r]));
      return lignes.map((l) => {
        const dernier = l.dernier as Message;
        return {
          conversation: {
            id: l.id,
            client_id: l.client_id,
            prestataire: { nom_entreprise: l.prestataire_nom, profil_id: l.prestataire_profil_id },
            client: { nom_complet: l.client_nom },
          },
          dernier,
          reservation: dernier.reservation_id ? parId.get(dernier.reservation_id) ?? null : null,
          nonLus: l.non_lus,
        };
      });
    },
    [supabase],
  );

  const charger = useCallback(async () => {
    const liste = await lire(Math.min(affichees.current, 100));
    // Liste déjà affichée : on la garde ; sinon, on dit que le chargement a raté.
    if (!liste) return setEchec(true);
    setEchec(false);
    setFils(liste);
    setToutCharge(liste.length < affichees.current);
  }, [lire]);

  async function plusAnciennes() {
    if (!fils?.length) return;
    const suite = await lire(PAGE, fils[fils.length - 1].dernier.created_at);
    if (!suite) return;
    const deja = new Set(fils.map((f) => f.conversation.id));
    const liste = [...fils, ...suite.filter((f) => !deja.has(f.conversation.id))];
    affichees.current = liste.length;
    setFils(liste);
    setToutCharge(suite.length < PAGE);
  }

  useEffect(() => {
    charger();
    // Seules mes conversations : un message écrit ou lu y remonte l'activité.
    let minuterie: ReturnType<typeof setTimeout> | undefined;
    const regrouper = () => {
      clearTimeout(minuterie);
      minuterie = setTimeout(charger, 300);
    };
    const canal = supabase
      .channel('liste-messages')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'conversations', filter: `client_id=eq.${moi.id}` }, regrouper)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'conversations', filter: `prestataire_profil_id=eq.${moi.id}` }, regrouper)
      .subscribe();
    return () => {
      clearTimeout(minuterie);
      supabase.removeChannel(canal);
    };
  }, [charger, supabase, moi.id]);

  return (
    <div className="pile liste-conversations">
      {actif ? <h2>{t('Messages')}</h2> : <h1>{t('Messages')}</h1>}
      {fils === null ? (
        echec ? <ErreurChargement onReessayer={charger} /> : <Chargement enLigne />
      ) : fils.length === 0 ? (
        <div className="vide">
          <IllustrationVide sujet="messages" />
          <h2>{t('Aucune conversation')}</h2>
          <p>{t('La conversation avec un prestataire démarre avec votre demande de réservation.')}</p>
          <Link className="bouton vide" href="/recherche">
            {t('Rechercher')}
          </Link>
        </div>
      ) : (
        <div className="pile">
          {fils.map((f) => {
            const jeSuisPrestataire = f.conversation.prestataire?.profil_id === moi.id;
            const nom = jeSuisPrestataire ? nomClient(f.conversation.client?.nom_complet, f.conversation.client_id, t('Client')) : f.conversation.prestataire?.nom_entreprise ?? t('Prestataire');
            const prefixe = f.dernier.auteur_id === moi.id ? t('Vous : ') : '';
            const extrait =
              f.dernier.type === 'demande' && f.reservation
                ? `${natureDemande(o, f.reservation)} · ${momentDemande(o, f.reservation)}`
                : f.dernier.type === 'proposition'
                  ? `${prefixe}${texteMessage(o, f.dernier.contenu.split('\n')[0])}`
                  : f.dernier.type === 'media'
                    ? `${prefixe}${f.dernier.media_type === 'video' ? t('Vidéo') : f.dernier.media_type === 'document' ? t('Document') : t('Photo')}`
                    : `${prefixe}${texteMessage(o, f.dernier.contenu)}`;
            return (
              <Link
                key={f.conversation.id}
                href={`/messages/${f.conversation.id}`}
                className="rangee"
                aria-current={f.conversation.id === actif ? 'page' : undefined}
              >
                <span className="avatar" aria-hidden="true">
                  {initiales(nom)}
                </span>
                <span className="plein">
                  <strong style={{ display: 'block' }}>
                    {nom}
                  </strong>
                  <span className={`coupe petit ${f.nonLus ? '' : 'secondaire'}`} style={{ display: 'block' }}>
                    {extrait}
                  </span>
                </span>
                <span className="pile" style={{ justifyItems: 'end', gap: 4 }}>
                  <span className="tertiaire chiffres">{o.dateHeure(f.dernier.created_at)}</span>
                  {f.nonLus ? <span className="pastille-compteur">{f.nonLus}</span> : null}
                </span>
              </Link>
            );
          })}
          {toutCharge ? null : (
            <button className="bouton discret" onClick={plusAnciennes}>
              {t('Conversations plus anciennes')}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
