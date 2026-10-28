'use client';
import { useCallback, useEffect, useState } from 'react';
import { heureSaisie, messageReport, reportPossible, type PropositionReport } from '@presta/schemas';
import type { Reservation } from '@presta/types';
import { supabaseNavigateur } from '@/lib/supabase/client';
import type { Outils } from '@/lib/outils';

/**
 * Report bilatéral (lot P1-3, D5) : proposer un autre créneau, ou répondre à celui de l'autre
 * partie. Rien ne bouge sans accord ; le serveur revérifie le créneau à l'acceptation.
 */
export function Report({ r, moi, o, onChange }: { r: Reservation; moi: string; o: Outils; onChange: () => void }) {
  const { t } = o;
  const [enCours, setEnCours] = useState<PropositionReport | null | undefined>(undefined);
  const [ouvert, setOuvert] = useState(false);
  const [date, setDate] = useState('');
  const [heure, setHeure] = useState('');
  const [suivantes, setSuivantes] = useState(false);
  const [message, setMessage] = useState('');
  const [action, setAction] = useState<{ encours: boolean; erreur?: string }>({ encours: false });

  const charger = useCallback(() => {
    supabaseNavigateur()
      .from('reports')
      .select('*')
      .eq('reservation_id', r.id)
      .eq('statut', 'proposee')
      .maybeSingle()
      .then(({ data }) => setEnCours((data ?? null) as PropositionReport | null));
  }, [r.id]);
  useEffect(charger, [charger]);

  async function executer(appel: () => PromiseLike<{ error: { hint?: string } | null }>) {
    setAction({ encours: true });
    const { error } = await appel();
    if (error) return setAction({ encours: false, erreur: t(messageReport(error.hint)) });
    setAction({ encours: false });
    setOuvert(false);
    charger();
    onChange();
  }

  function proposer(e: React.FormEvent) {
    e.preventDefault();
    const h = r.type_creneau === 'horaire' ? heureSaisie(heure) : null;
    if (r.type_creneau === 'horaire' && !h) return setAction({ encours: false, erreur: t(messageReport('heure_requise')) });
    void executer(() =>
      supabaseNavigateur().rpc('proposer_report', {
        reservation: r.id,
        nouvelle_date: date,
        nouvelle_heure: h ?? undefined,
        portee: suivantes ? 'suivantes' : 'occurrence',
        message: message.trim() || undefined,
      }),
    );
  }

  if (enCours === undefined) return null;
  const creneau = (jour: string, heureDebut: string | null) =>
    heureDebut ? `${o.dateCourte(jour)} · ${o.heure(Number(heureDebut.slice(0, 2)) * 60 + Number(heureDebut.slice(3, 5)))}` : o.dateCourte(jour);

  if (enCours) {
    const deMoi = enCours.auteur_id === moi;
    return (
      <div className="carte pile report">
        <strong>{t('Report proposé')}</strong>
        <span>
          {t('Du {avant} au {apres}', {
            avant: creneau(enCours.ancienne_date, enCours.ancienne_heure),
            apres: creneau(enCours.nouvelle_date, enCours.nouvelle_heure),
          })}
          {enCours.portee === 'suivantes' ? ` · ${t('avec les dates suivantes')}` : ''}
        </span>
        {enCours.message ? <p className="secondaire" style={{ margin: 0 }}>{enCours.message}</p> : null}
        {enCours.tardif ? <span className="tertiaire petit">{t('Proposé tardivement : moins que le préavis habituel avant la date prévue.')}</span> : null}
        {action.erreur ? <p className="erreur" role="alert">{action.erreur}</p> : null}
        {deMoi ? (
          <div className="ligne">
            <span className="tertiaire petit">{t('En attente de la réponse de l’autre partie.')}</span>
            <button className="bouton discret petit" disabled={action.encours} onClick={() => executer(() => supabaseNavigateur().rpc('retirer_report', { report: enCours.id }))}>
              {t('Retirer')}
            </button>
          </div>
        ) : (
          <div className="ligne">
            <button className="bouton plein petit" disabled={action.encours} onClick={() => executer(() => supabaseNavigateur().rpc('repondre_report', { report: enCours.id, accepter: true }))}>
              {t('Accepter le report')}
            </button>
            <button className="bouton vide petit" disabled={action.encours} onClick={() => executer(() => supabaseNavigateur().rpc('repondre_report', { report: enCours.id, accepter: false }))}>
              {t('Garder la date prévue')}
            </button>
          </div>
        )}
      </div>
    );
  }

  if (!reportPossible(r)) return null;
  if (!ouvert) {
    return (
      <button className="lien petit" type="button" onClick={() => setOuvert(true)} style={{ alignSelf: 'flex-start', minHeight: 44 }}>
        {t('Proposer un autre créneau')}
      </button>
    );
  }
  const demain = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  return (
    <form className="carte pile report" onSubmit={proposer}>
      <strong>{t('Proposer un autre créneau')}</strong>
      <p className="tertiaire petit" style={{ margin: 0 }}>
        {t('Rien ne change tant que l’autre partie n’a pas accepté. La durée de la prestation reste la même.')}
      </p>
      <div className="ligne">
        <label className="champ">
          <span>{t('Nouvelle date')}</span>
          <input type="date" required min={demain} value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
        {r.type_creneau === 'horaire' ? (
          <label className="champ">
            <span>{t('Heure de début')}</span>
            <input type="time" required value={heure} onChange={(e) => setHeure(e.target.value)} />
          </label>
        ) : null}
      </div>
      {r.serie_id ? (
        <label className="bascule">
          <input type="checkbox" checked={suivantes} onChange={(e) => setSuivantes(e.target.checked)} />
          <span>{t('Décaler aussi les dates suivantes de la série')}</span>
        </label>
      ) : null}
      <label className="champ">
        <span>{t('Message (facultatif)')}</span>
        <textarea maxLength={500} value={message} onChange={(e) => setMessage(e.target.value)} />
      </label>
      {action.erreur ? <p className="erreur" role="alert">{action.erreur}</p> : null}
      <div className="ligne">
        <button className="bouton plein petit" type="submit" disabled={action.encours || !date}>
          {t('Envoyer la proposition')}
        </button>
        <button className="bouton discret petit" type="button" onClick={() => setOuvert(false)}>
          {t('Annuler')}
        </button>
      </div>
    </form>
  );
}
