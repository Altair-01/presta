'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { fermerSession } from '@/app/actions/compte';
import { ecouterSession, sessionChangee, sessionNavigateur } from '@/lib/supabase/session';
import { useOutils } from './Langue';

const PRIVEES = /^\/(compte|messages|reservations|favoris|notifications|espace|admin|devis|avis|litiges|nouveau-mot-de-passe)(\/|$)/;
const EVENEMENTS = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;

/**
 * Déconnexion après inactivité, dans la page. Le serveur tient la même règle à
 * chaque requête (proxy.ts) ; ici, on n'attend pas la requête suivante : un
 * onglet laissé ouvert sur une conversation ou un dossier se ferme de lui-même.
 *
 * Une minute avant l'échéance, un avertissement laisse le temps de rester.
 * L'activité d'un onglet vaut pour tous (BroadcastChannel), et le serveur en
 * est prévenu au plus une fois par minute (/api/activite).
 */
export function SurveillanceSession() {
  const { t } = useOutils();
  const chemin = usePathname();
  const router = useRouter();
  const [connecte, setConnecte] = useState(false);
  const [limites, setLimites] = useState<{ site: number; equipe: number } | null>(null);
  const [reste, setReste] = useState<number | null>(null);
  const derniere = useRef(Date.now());
  const dernierSignal = useRef(0);
  const canal = useRef<BroadcastChannel | null>(null);
  const enCours = useRef(false);
  const rester = useRef<HTMLButtonElement>(null);

  // Connexion, déconnexion (y compris dans un autre onglet).
  useEffect(() => {
    let avant = false;
    const suivre = (connectee: boolean) => {
      // Déconnecté ailleurs alors qu'on regardait une page privée : on la quitte.
      if (avant && !connectee && PRIVEES.test(window.location.pathname)) {
        router.replace(`/connexion?retour=${encodeURIComponent(window.location.pathname + window.location.search)}`);
      }
      avant = connectee;
      setConnecte(connectee);
      if (connectee) derniere.current = Date.now();
    };
    sessionNavigateur().then((s) => suivre(!!s));
    return ecouterSession((s) => suivre(!!s));
  }, [router]);

  useEffect(() => {
    if (!connecte) return;
    // Client complet chargé à la demande : une page publique visitée sans compte ne le charge pas.
    import('@/lib/supabase/client')
      .then(({ supabaseNavigateur }) => supabaseNavigateur().rpc('limites_session'))
      .then(({ data }) => {
        const d = (data ?? {}) as { inactivite_minutes?: number; inactivite_equipe_minutes?: number };
        setLimites({ site: (d.inactivite_minutes ?? 60) * 60_000, equipe: (d.inactivite_equipe_minutes ?? 30) * 60_000 });
      });
  }, [connecte]);

  const noter = useCallback((depuisUnAutreOnglet = false) => {
    derniere.current = Date.now();
    setReste(null);
    if (depuisUnAutreOnglet) return;
    canal.current?.postMessage(derniere.current);
    if (Date.now() - dernierSignal.current > 60_000) {
      dernierSignal.current = Date.now();
      fetch('/api/activite', { method: 'POST', credentials: 'same-origin', cache: 'no-store' }).catch(() => {});
    }
  }, []);

  // Ce qui compte comme activité : toucher, cliquer, taper, faire défiler.
  useEffect(() => {
    if (!connecte) return;
    canal.current = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('presta-activite');
    if (canal.current) {
      canal.current.onmessage = (e: MessageEvent<number>) => {
        derniere.current = Math.max(derniere.current, Number(e.data) || 0);
        setReste(null);
      };
    }
    const surActivite = () => noter();
    EVENEMENTS.forEach((e) => window.addEventListener(e, surActivite, { passive: true }));
    return () => {
      EVENEMENTS.forEach((e) => window.removeEventListener(e, surActivite));
      canal.current?.close();
      canal.current = null;
    };
  }, [connecte, noter]);

  const deconnecter = useCallback(
    async (raison: 'inactivite' | null) => {
      if (enCours.current) return;
      enCours.current = true;
      setReste(null);
      const retour = window.location.pathname + window.location.search;
      await fermerSession('local').catch(() => {});
      await sessionChangee();
      enCours.current = false;
      router.replace(`/connexion?${raison ? `raison=${raison}&` : ''}retour=${encodeURIComponent(retour)}`);
    },
    [router],
  );

  // Le compte à rebours. Revérifié aussi au retour sur l'onglet : un ordinateur
  // mis en veille ne rattrape pas ses minuteries.
  useEffect(() => {
    if (!connecte || !limites) return;
    const verifier = () => {
      const limite = window.location.pathname.startsWith('/admin') ? limites.equipe : limites.site;
      const inactif = Date.now() - derniere.current;
      if (inactif >= limite) return void deconnecter('inactivite');
      setReste(limite - inactif <= 60_000 ? Math.ceil((limite - inactif) / 1000) : null);
    };
    verifier();
    const minuterie = window.setInterval(verifier, 1000);
    document.addEventListener('visibilitychange', verifier);
    return () => {
      window.clearInterval(minuterie);
      document.removeEventListener('visibilitychange', verifier);
    };
  }, [connecte, limites, chemin, deconnecter]);

  const avertir = reste !== null;
  useEffect(() => {
    if (avertir) rester.current?.focus();
  }, [avertir]);

  if (!avertir) return null;
  return (
    <div className="alerte-session" role="alertdialog" aria-labelledby="alerte-session-titre" aria-describedby="alerte-session-texte">
      <strong id="alerte-session-titre">{t('Toujours là ?')}</strong>
      <p id="alerte-session-texte" className="secondaire">
        {t('Faute d’activité, vous serez déconnecté dans {n} s.', { n: reste })}
      </p>
      <div className="ligne">
        <button ref={rester} type="button" className="bouton plein petit" onClick={() => noter()}>
          {t('Rester connecté')}
        </button>
        <button type="button" className="bouton discret petit" onClick={() => deconnecter(null)}>
          {t('Me déconnecter')}
        </button>
      </div>
    </div>
  );
}
