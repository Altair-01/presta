'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import type { User } from '@supabase/supabase-js';
import { plageHebdo } from '@presta/schemas';
import { supabaseNavigateur } from '@/lib/supabase/client';
import { hhmm } from '@/lib/calendrier';
import { Calendrier } from '@/components/Calendrier';
import { Connecte } from '@/components/Connecte';
import { useOutils } from '@/components/Langue';
import { Chargement } from '@/components/Chargement';
import { useModifications } from '@/lib/client/useModifications';
import { AbandonModifications } from '@/components/AbandonModifications';

type Jour = { ouvert: boolean; debut: number; fin: number };
const minutes = (h: string) => Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5));
const HEURES = Array.from({ length: 48 }, (_, i) => i * 30);

function Planning({ moi }: { moi: User }) {
  const o = useOutils();
  const { t } = o;
  const supabase = supabaseNavigateur();
  const JOURS = [t('Lundi'), t('Mardi'), t('Mercredi'), t('Jeudi'), t('Vendredi'), t('Samedi'), t('Dimanche')];
  const [fiche, setFiche] = useState<{ id: string; capacite: number } | null | undefined>(undefined);
  const [semaine, setSemaine] = useState<Jour[]>([]);
  const [capacite, setCapacite] = useState(1);
  const [jourChoisi, setJourChoisi] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ton: 'succes' | 'erreur'; texte: string } | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [recharge, setRecharge] = useState(0);
  // Chargement raté : on le dit, et rien ne s'enregistre par-dessus le vrai
  // planning, qu'on n'a pas pu lire.
  const [echec, setEchec] = useState(false);
  const [charge, setCharge] = useState(false);
  const modifications = useModifications(JSON.stringify([semaine, capacite]), charge);

  const charger = useCallback(async () => {
    setEchec(false);
    const { data: f, error: eFiche } = await supabase.from('prestataires').select('id, capacite').eq('profil_id', moi.id).maybeSingle();
    if (eFiche) return setEchec(true);
    setFiche(f ?? null);
    if (!f) return;
    setCapacite(f.capacite);
    const { data, error } = await supabase.from('disponibilites_hebdo').select('*').eq('prestataire_id', f.id);
    if (error) return setEchec(true);
    const plan = Array.from({ length: 7 }, () => ({ ouvert: false, debut: 9 * 60, fin: 18 * 60 }));
    for (const p of data ?? []) plan[p.jour_semaine - 1] = { ouvert: true, debut: minutes(p.heure_debut), fin: minutes(p.heure_fin) };
    setSemaine(plan);
    setCharge(true);
    setRecharge((r) => r + 1);
  }, [supabase, moi.id]);
  useEffect(() => {
    charger();
  }, [charger]);

  if (echec) {
    return (
      <div className="page etroite vide" role="alert">
        <h2>{t('Impossible de charger votre planning.')}</h2>
        <p>{t('Rien n’a été modifié. Vérifiez votre connexion, puis réessayez.')}</p>
        <button className="bouton vide" onClick={charger}>
          {t('Réessayer')}
        </button>
      </div>
    );
  }
  if (fiche === undefined) return <Chargement />;
  if (!fiche) {
    return (
      <div className="page etroite vide">
        <h2>{t('Créez d’abord votre fiche')}</h2>
        <p>{t('Le planning se rattache à votre fiche prestataire.')}</p>
        <Link className="bouton vide" href="/espace/fiche">
          {t('Créer ma fiche')}
        </Link>
      </div>
    );
  }

  const modifier = (i: number, c: Partial<Jour>) => {
    setMessage(null);
    setSemaine((s) => s.map((j, k) => (k === i ? { ...j, ...c } : j)));
  };

  async function enregistrer() {
    if (!fiche || envoi) return;
    const plages = semaine
      .map((j, i) => ({ jour_semaine: i + 1, heure_debut: hhmm(j.debut), heure_fin: hhmm(j.fin), ouvert: j.ouvert }))
      .filter((p) => p.ouvert)
      .map(({ ouvert: _o, ...p }) => p);
    for (const p of plages) {
      const v = plageHebdo.safeParse(p);
      if (!v.success) return setMessage({ ton: 'erreur', texte: `${JOURS[p.jour_semaine - 1]} : ${t(v.error.issues[0].message)}` });
    }
    setEnvoi(true);
    // Une seule transaction côté serveur : le planning est remplacé en entier, ou pas du tout.
    try {
      const { error } = await supabase.rpc('enregistrer_semaine', { plages, ...(capacite !== fiche.capacite ? { capacite } : {}) });
      if (error) return setMessage({ ton: 'erreur', texte: t('Planning non enregistré. Vérifiez votre connexion.') });
      modifications.accepter();
      setFiche({ ...fiche, capacite });
      setRecharge((r) => r + 1);
      setMessage({ ton: 'succes', texte: t('Planning enregistré.') });
    } catch { setMessage({ ton: 'erreur', texte: t('Planning non enregistré. Vérifiez votre connexion.') }); }
    finally { setEnvoi(false); }
  }

  async function exception(disponible: boolean | null) {
    if (!fiche || !jourChoisi) return;
    const { error } = await supabase.rpc('definir_exception', { jour: jourChoisi, ...(disponible !== null ? { disponible } : {}) });
    if (error) return setMessage({ ton: 'erreur', texte: t('Jour non modifié. Vérifiez votre connexion.') });
    setJourChoisi(null);
    setRecharge((r) => r + 1);
  }

  return (
    <div className="page etroite">
      <Link href="/espace">← {t('Préparation de votre activité')}</Link>
      <fieldset className="formulaire-activite" disabled={envoi || !charge}>
      <legend className="visuellement-cache">{t('Mes disponibilités')}</legend>
      <div className="pile">
        <h1>{t('Mes disponibilités')}</h1>
        <p className="secondaire">{t('Les clients ne peuvent demander que des créneaux ouverts.')}</p>
      </div>
      <section className="pile">
        {semaine.map((j, i) => (
          <div key={i} className="carte ligne entre" style={{ padding: 14 }}>
            <label className="bascule" style={{ alignItems: 'center', minWidth: 160 }}>
              <input type="checkbox" checked={j.ouvert} aria-label={t('{jour} ouvert', { jour: JOURS[i] })} onChange={(e) => modifier(i, { ouvert: e.target.checked })} />
              <strong>{JOURS[i]}</strong>
            </label>
            {j.ouvert ? (
              <div className="ligne">
                <select className="saisie" style={{ width: 110 }} aria-label={t('Début')} value={j.debut} onChange={(e) => modifier(i, { debut: Number(e.target.value) })}>
                  {HEURES.filter((h) => h < j.fin).map((h) => (
                    <option key={h} value={h}>
                      {hhmm(h)}
                    </option>
                  ))}
                </select>
                →
                <select className="saisie" style={{ width: 110 }} aria-label={t('Fin')} value={j.fin} onChange={(e) => modifier(i, { fin: Number(e.target.value) })}>
                  {HEURES.filter((h) => h > j.debut).map((h) => (
                    <option key={h} value={h}>
                      {hhmm(h)}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <span className="tertiaire">{t('Fermé')}</span>
            )}
          </div>
        ))}
      </section>
      <section className="pile">
        <h2>{t('Clients en même temps')}</h2>
        <p className="tertiaire">{t('Au-delà, le créneau est complet. Un seul si vous travaillez seul ; plus si vous avez des fauteuils ou une équipe.')}</p>
        <div className="puces">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <button key={n} type="button" className="puce" aria-pressed={capacite === n} onClick={() => setCapacite(n)}>
              {n}
            </button>
          ))}
        </div>
      </section>
      {modifications.modifie ? <p className="secondaire" role="status">{t('Planning modifié, pas encore enregistré.')}</p> : null}
      {message ? <p className={message.ton} role={message.ton === 'erreur' ? 'alert' : 'status'}>{message.texte}</p> : null}
      <button className="bouton plein" disabled={envoi} onClick={enregistrer} style={{ justifySelf: 'start' }}>
        {t('Enregistrer le planning')}
      </button>
      </fieldset>
      <AbandonModifications etat={modifications} />

      <section className="pile">
        <h2>{t('Exceptions')}</h2>
        <p className="tertiaire">{t('Choisissez un jour pour le fermer ou l’ouvrir exceptionnellement.')}</p>
        <Calendrier prestataireId={fiche.id} debut={jourChoisi} onChoisir={setJourChoisi} toutSelectionnable recharge={recharge} />
        {jourChoisi ? (
          <div className="ligne">
            <strong>{o.dateCourte(jourChoisi)}</strong>
            <button className="bouton vide petit" onClick={() => exception(false)}>
              {t('Fermer ce jour')}
            </button>
            <button className="bouton vide petit" onClick={() => exception(true)}>
              {t('Ouvrir ce jour')}
            </button>
            <button className="bouton discret" onClick={() => exception(null)}>
              {t('Revenir au planning')}
            </button>
          </div>
        ) : null}
      </section>
    </div>
  );
}

export default function Page() {
  return <Connecte>{(moi) => <Planning key={moi.id} moi={moi} />}</Connecte>;
}
