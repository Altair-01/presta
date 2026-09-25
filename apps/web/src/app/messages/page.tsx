'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import type { User } from '@supabase/supabase-js';
import type { Message } from '@presta/types';
import { supabaseNavigateur } from '@/lib/supabase/client';
import { initiales } from '@/lib/outils';
import { natureDemande, momentDemande, SELECTION_RESERVATION, type ReservationListee } from '@/lib/reservations';
import { Connecte } from '@/components/Connecte';
import { useOutils } from '@/components/Langue';

type Conversation = {
  id: string;
  client_id: string;
  prestataire: { nom_entreprise: string; profil_id: string } | null;
  client: { nom_complet: string | null } | null;
};
type Fil = { conversation: Conversation; dernier: Message; reservation: ReservationListee | null; nonLus: number };

function Liste({ moi }: { moi: User }) {
  const o = useOutils();
  const { t } = o;
  const [fils, setFils] = useState<Fil[] | null>(null);
  const supabase = supabaseNavigateur();

  const charger = useCallback(async () => {
    const [{ data: conversations }, { data: reservations }] = await Promise.all([
      supabase
        .from('conversations')
        .select('id, client_id, prestataire:prestataires(nom_entreprise, profil_id), client:profils!conversations_client_id_fkey(nom_complet)'),
      supabase.from('reservations').select(SELECTION_RESERVATION),
    ]);
    const liste = (conversations ?? []) as unknown as Conversation[];
    if (!liste.length) return setFils([]);
    const { data: messages } = await supabase
      .from('messages')
      .select('*')
      .in(
        'conversation_id',
        liste.map((c) => c.id),
      )
      .order('created_at', { ascending: false });
    const parId = new Map(((reservations ?? []) as unknown as ReservationListee[]).map((r) => [r.id, r]));
    const resultat: Fil[] = [];
    for (const c of liste) {
      const duFil = ((messages ?? []) as Message[]).filter((m) => m.conversation_id === c.id);
      if (!duFil[0]) continue;
      resultat.push({
        conversation: c,
        dernier: duFil[0],
        reservation: duFil[0].reservation_id ? parId.get(duFil[0].reservation_id) ?? null : null,
        nonLus: duFil.filter((m) => m.lu_le === null && m.auteur_id !== moi.id).length,
      });
    }
    resultat.sort((a, b) => b.dernier.created_at.localeCompare(a.dernier.created_at));
    setFils(resultat);
  }, [supabase, moi.id]);

  useEffect(() => {
    charger();
    const canal = supabase
      .channel('liste-messages')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, () => charger())
      .subscribe();
    return () => {
      supabase.removeChannel(canal);
    };
  }, [charger, supabase]);

  return (
    <div className="page etroite">
      <h1>{t('Messages')}</h1>
      {fils === null ? null : fils.length === 0 ? (
        <div className="vide">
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
            const nom = jeSuisPrestataire ? f.conversation.client?.nom_complet ?? t('Client') : f.conversation.prestataire?.nom_entreprise ?? t('Prestataire');
            const prefixe = f.dernier.auteur_id === moi.id ? t('Vous : ') : '';
            const extrait =
              f.dernier.type === 'demande' && f.reservation
                ? `${natureDemande(o, f.reservation)} · ${momentDemande(o, f.reservation)}`
                : f.dernier.type === 'proposition'
                  ? `${prefixe}${f.dernier.contenu.split('\n')[0]}`
                  : f.dernier.type === 'media'
                    ? `${prefixe}${f.dernier.media_type === 'video' ? t('Vidéo') : t('Photo')}`
                    : `${prefixe}${f.dernier.contenu}`;
            return (
              <Link key={f.conversation.id} href={`/messages/${f.conversation.id}`} className="rangee">
                <span className="avatar" aria-hidden="true">
                  {initiales(nom)}
                </span>
                <span className="plein">
                  <strong className="coupe" style={{ display: 'block' }}>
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
        </div>
      )}
    </div>
  );
}

export default function Messages() {
  return <Connecte>{(moi) => <Liste moi={moi} />}</Connecte>;
}
