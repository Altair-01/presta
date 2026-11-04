'use client';
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { useUtilisateur } from '@/lib/client/session';
import { supabaseNavigateur } from '@/lib/supabase/client';
import { suivreCompteursActivite, type CompteursActivite } from '@/lib/client/compteurs-activite';
import { ContexteActivite } from './ContexteActivite';

/** Monté par le serveur uniquement pour un compte connecté : pas de SDK temps réel sur l'accueil visiteur. */
export function FournisseurActivite({ children, compteInitial }: { children: ReactNode; compteInitial: string }) {
  const moi = useUtilisateur();
  const compte = moi?.id === compteInitial ? moi.id : undefined;
  const nom = useId();
  const [etat, setEtat] = useState<CompteursActivite | null>(null);
  const suivi = useRef<ReturnType<typeof suivreCompteursActivite> | null>(null);
  const supabase = supabaseNavigateur();
  const recharger = useCallback(() => { void suivi.current?.recharger(); }, []);
  useEffect(() => {
    if (!compte) return;
    const source = suivreCompteursActivite(compte, async (type) => {
      if (type === 'messages') {
        const { data, error } = await supabase.rpc('nombre_non_lus');
        return error ? null : data;
      }
      const { count, error } = await supabase.from('notifications').select('id', { count: 'exact', head: true })
        .eq('destinataire_id', compte).is('lue_le', null);
      return error ? null : count;
    }, setEtat);
    suivi.current = source;
    void source.recharger();
    let minuterie: ReturnType<typeof setTimeout> | undefined;
    const messagesChanges = () => {
      clearTimeout(minuterie);
      minuterie = setTimeout(() => { void source.charger('messages'); }, 300);
    };
    let actif = true;
    const canal = supabase.channel(`activite-${nom}-${compte}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'conversations', filter: `client_id=eq.${compte}` }, messagesChanges)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'conversations', filter: `prestataire_profil_id=eq.${compte}` }, messagesChanges)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `destinataire_id=eq.${compte}` }, () => { void source.charger('notifications'); })
      ;
    // Le client partagé peut avoir été créé avant la connexion. Avec accessToken personnalisé,
    // réauthentifier le temps réel avant de rejoindre le canal du compte courant.
    void (async () => {
      try {
        await supabase.realtime.setAuth();
        if (actif) canal.subscribe((statut) => { if (statut === 'SUBSCRIBED') void source.recharger(); });
      } catch { /* Lectures initiales conservées ; le retour à la page permet de réessayer. */ }
    })();
    const retour = () => { if (document.visibilityState === 'visible') void source.recharger(); };
    window.addEventListener('focus', retour);
    document.addEventListener('visibilitychange', retour);
    return () => {
      actif = false;
      source.arreter();
      suivi.current = null;
      clearTimeout(minuterie);
      supabase.removeChannel(canal);
      window.removeEventListener('focus', retour);
      document.removeEventListener('visibilitychange', retour);
    };
  }, [compte, nom, supabase]);
  // Un autre compte ne voit jamais les compteurs précédents, même avant le nouvel effet.
  const messages = compte && etat?.compte === compte ? etat.messages : null;
  const notifications = compte && etat?.compte === compte ? etat.notifications : null;
  const valeur = useMemo(() => ({ compte, messages, notifications, recharger }), [compte, messages, notifications, recharger]);
  return <ContexteActivite value={valeur}>{children}</ContexteActivite>;
}
