'use client';
import { useCallback, useEffect, useState } from 'react';
import { decrireAppareil } from '@presta/schemas';
import { supabaseNavigateur } from '@/lib/supabase/client';
import { useOutils } from '@/components/Langue';

type Session = { id: string; creee_le: string; active_le: string; appareil: string | null; adresse: string | null; courante: boolean };

/**
 * Appareils connectés au compte : navigateurs et applications, avec leur
 * dernière activité. On en ferme un à distance (téléphone perdu, ordinateur
 * partagé) ; il perd l'accès au plus tard dans l'heure.
 */
export function Appareils() {
  const o = useOutils();
  const { t } = o;
  const [sessions, setSessions] = useState<Session[] | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [fermeture, setFermeture] = useState<string | null>(null);

  // Lecture ratée : on le dit, au lieu de cacher la section comme si elle était vide.
  const [echec, setEchec] = useState(false);
  const charger = useCallback(() => {
    supabaseNavigateur()
      .rpc('mes_sessions')
      .then(({ data, error }) => {
        setEchec(!!error);
        if (!error) setSessions((data ?? []) as Session[]);
      });
  }, []);
  useEffect(charger, [charger]);

  async function fermer(id: string) {
    setFermeture(id);
    setErreur(null);
    const { error } = await supabaseNavigateur().rpc('fermer_une_session', { session: id });
    setFermeture(null);
    if (error) setErreur(t('Appareil non déconnecté. Vérifiez votre connexion, puis réessayez.'));
    charger();
  }

  const nom = (agent: string | null) => {
    const a = decrireAppareil(agent);
    if (a.genre === 'application') return a.systeme ? t('Application sur {systeme}', { systeme: a.systeme }) : t('Application Presta Konnect');
    if (a.genre === 'navigateur') return a.systeme ? t('{navigateur} sur {systeme}', { navigateur: a.navigateur!, systeme: a.systeme }) : a.navigateur!;
    return t('Navigateur, site prestakonnect.com');
  };

  if (echec && !sessions) {
    return (
      <section className="pile">
        <span className="titre-section">{t('Appareils connectés')}</span>
        <p className="erreur" role="alert">
          {t('Impossible de charger ces informations.')}{' '}
          <button type="button" className="lien-compact" onClick={charger}>
            {t('Réessayer')}
          </button>
        </p>
      </section>
    );
  }
  if (!sessions?.length) return null;
  return (
    <section className="pile">
      <span className="titre-section">{t('Appareils connectés')}</span>
      {sessions.map((s) => (
        <div key={s.id} className="rangee">
          <span className="plein">
            <strong style={{ display: 'block' }}>
              {nom(s.appareil)}
              {s.courante ? <span className="secondaire"> · {t('cet appareil')}</span> : null}
            </strong>
            <span className="tertiaire petit">
              {t('Dernière activité : {date}', { date: o.dateHeure(s.active_le) })}
              {s.adresse ? ` · ${s.adresse}` : ''}
            </span>
          </span>
          {s.courante ? null : (
            <button type="button" className="bouton discret petit" disabled={fermeture === s.id} onClick={() => fermer(s.id)}>
              {t('Déconnecter')}
            </button>
          )}
        </div>
      ))}
      {erreur ? (
        <p className="erreur" role="alert">
          {erreur}
        </p>
      ) : null}
      <p className="tertiaire petit">
        {t('Sans activité pendant un moment, le site vous déconnecte de lui-même. Un appareil déconnecté ici perd l’accès au compte dans l’heure.')}
      </p>
    </section>
  );
}
