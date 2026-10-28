'use client';
import type { Reprise } from '@presta/schemas';
import { evenement } from '@/lib/evenements';
import { Fragment, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { ChampDemande, JourCalendrier, PrestationAvecOptions, TypeCreneau } from '@presta/types';
import { supabaseNavigateur } from '@/lib/supabase/client';
import { hhmm, heuresPossibles, iso } from '@/lib/calendrier';
import { dureeAffichee, prixAffiche, actionDe } from '@/lib/outils';
import { Calendrier } from '@/components/Calendrier';
import { useOutils } from '@/components/Langue';

type Frequence = 'hebdo' | 'bimensuel' | 'mensuel';

/**
 * « obligatoire » ou « facultatif », écrit à côté d'un libellé : un champ
 * obligatoire ne se devine pas (retour du 06/10/2026). Le mot et le cadre de
 * l'obligatoire le disent, pas la couleur seule.
 */
function Mention({ requis }: { requis: boolean }) {
  const { t } = useOutils();
  // L'espace sépare le mot du libellé pour les lecteurs d'écran (« Lieu obligatoire »).
  return (
    <>
      {' '}
      <span className={requis ? 'mention mention-requise' : 'mention'}>{requis ? t('obligatoire') : t('facultatif')}</span>
    </>
  );
}

/** Une question du métier, rendue selon son type. */
function Question({ champ, valeur, onChange }: { champ: ChampDemande; valeur: string; onChange: (v: string) => void }) {
  // Textes du modèle de métier affichés dans la langue de l'interface ; la
  // réponse envoyée garde le choix d'origine, que le serveur reconnaît.
  const { t, modele } = useOutils();
  const libelle = modele(champ.libelle);
  const aide = champ.aide ? modele(champ.aide) : null;
  // « obligatoire » ou « facultatif » est écrit à côté du libellé (Mention) :
  // l'exemple du champ, qui s'efface à la saisie, n'a plus à le dire.
  const indication = aide ?? undefined;
  switch (champ.type) {
    case 'choix':
      return (
        <fieldset className="pile" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend className="petit secondaire" style={{ marginBottom: 6 }}>
            {libelle}
            <Mention requis={champ.requis} />
          </legend>
          <div className="puces">
            {(champ.choix ?? []).map((c) => (
              <button key={c} type="button" className="puce" aria-pressed={valeur === c} onClick={() => onChange(valeur === c ? '' : c)}>
                {modele(c)}
              </button>
            ))}
          </div>
        </fieldset>
      );
    case 'oui_non':
      return (
        <label className="bascule">
          <div>
            {libelle}
            {aide ? <p className="tertiaire">{aide}</p> : null}
          </div>
          <input type="checkbox" checked={valeur === 'true'} onChange={(e) => onChange(e.target.checked ? 'true' : 'false')} />
        </label>
      );
    case 'photos':
      return (
        <div className="pile">
          <span className="petit secondaire">{libelle}</span>
          <p className="tertiaire">{t('Vous pourrez joindre vos photos dans la conversation, juste après l’envoi.')}</p>
        </div>
      );
    case 'texte_long':
      return (
        <label className="champ">
          <span>
            {libelle}
            <Mention requis={champ.requis} />
          </span>
          <textarea value={valeur} maxLength={1000} placeholder={indication} aria-required={champ.requis} onChange={(e) => onChange(e.target.value)} />
        </label>
      );
    default:
      return (
        <label className="champ">
          <span>
            {libelle}
            <Mention requis={champ.requis} />
          </span>
          <input
            value={valeur}
            aria-required={champ.requis}
            inputMode={champ.type === 'nombre' ? 'numeric' : undefined}
            maxLength={champ.type === 'date' ? 10 : 200}
            placeholder={champ.type === 'date' ? t('JJ/MM/AAAA') : indication}
            onChange={(e) => onChange(champ.type === 'nombre' ? e.target.value.replace(/\D/g, '') : e.target.value)}
          />
        </label>
      );
  }
}

/**
 * Demande — ou réservation directe — d'une prestation. Mêmes règles que
 * l'application ; le serveur revérifie tout (créneau, prix des options, réponses).
 */
export function Demande({
  prestataireId,
  prestation: p,
  clientId,
  date,
  reprise,
}: {
  prestataireId: string;
  prestation: PrestationAvecOptions;
  clientId: string;
  date?: string;
  /** « Réserver à nouveau » : réponses, options et quantité d'une réservation passée (jamais la date). */
  reprise?: Reprise;
}) {
  const o = useOutils();
  const { t, fcfa } = o;
  const router = useRouter();

  const [urgence, setUrgence] = useState(false);
  const [periode, setPeriode] = useState<'journee' | 'periode'>('journee');
  const [debut, setDebut] = useState<string | null>(date ?? null);
  const [fin, setFin] = useState<string | null>(null);
  const [heure, setHeure] = useState<number | null>(null);
  const [jours, setJours] = useState<Record<string, JourCalendrier>>({});
  const [reponses, setReponses] = useState<Record<string, string>>(reprise?.reponses ?? {});
  const [quantite, setQuantite] = useState(reprise?.quantite ?? '');
  const [options, setOptions] = useState<Record<string, number>>(reprise?.options ?? {});
  const [repetition, setRepetition] = useState<Frequence | null>(null);
  const [fois, setFois] = useState(4);
  const [message, setMessage] = useState('');
  // D4 : la zone part avec la demande, l'adresse précise à la confirmation (sauf partage).
  const [zone, setZone] = useState('');
  const [partageAdresse, setPartageAdresse] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [recharge, setRecharge] = useState(0);

  const livraison = p.forme === 'delai';
  const rendezVous = p.forme === 'creneau';
  const serieOuverte = p.accepte_recurrence && !urgence && !livraison && periode === 'journee';
  const serie = serieOuverte && repetition ? { frequence: repetition, occurrences: fois } : null;
  const questions = p.champs.filter((q) => !(livraison && q.type === 'date'));
  const premierLieu = questions.find((q) => q.type === 'lieu')?.cle;
  const demandeQuantite = p.regle_prix === 'unite' || (p.regle_prix === 'heure' && !rendezVous);
  const libelleQuantite = p.regle_prix === 'unite' ? t('Nombre ({unite})', { unite: p.unite ? o.modele(p.unite) : t('unités') }) : t('Nombre d’heures');
  const heures = rendezVous && debut && jours[debut] && p.duree_minutes ? heuresPossibles(jours[debut], p.duree_minutes) : [];
  const frequences: { v: Frequence; l: string }[] = [
    { v: 'hebdo', l: t('Chaque semaine') },
    { v: 'bimensuel', l: t('Toutes les deux semaines') },
    { v: 'mensuel', l: t('Chaque mois') },
  ];

  // Même calcul que le serveur ; indicatif, le serveur a le dernier mot.
  const estimation = useMemo(() => {
    const totalOptions = p.prestation_options.filter((x) => options[x.id]).reduce((s, x) => s + x.prix_fcfa * options[x.id], 0);
    const q = Number(quantite) || 1;
    const base =
      p.prix_fcfa === null
        ? null
        : p.regle_prix === 'fixe' || p.regle_prix === 'fourchette'
          ? p.prix_fcfa
          : p.regle_prix === 'unite'
            ? p.prix_fcfa * q
            : p.regle_prix === 'heure'
              ? Math.round(p.prix_fcfa * (rendezVous ? (p.duree_minutes ?? 60) / 60 : q))
              : null;
    if (base === null) return null;
    const bas = base + totalOptions;
    return p.regle_prix === 'fourchette' && p.prix_max_fcfa !== null
      ? t('{min} à {max}', { min: fcfa(bas), max: fcfa(p.prix_max_fcfa + totalOptions) })
      : fcfa(bas);
  }, [p, options, quantite, rendezVous, t, fcfa]);

  function choisir(jour: string) {
    setErreur(null);
    setHeure(null);
    if (periode !== 'periode' || !debut || fin || jour <= debut) {
      setDebut(jour);
      setFin(null);
      return;
    }
    const bloque = Object.values(jours).some((j) => j.jour > debut && j.jour < jour && j.etat !== 'libre');
    if (bloque) return setErreur(t('Un jour de cette période n’est pas disponible.'));
    setFin(jour);
  }

  function recapitulatif(): string | null {
    if (urgence) return t('Urgence · dès que possible');
    if (!debut) return null;
    const d = o.dateCourte(debut);
    let base: string;
    if (livraison) base = t('À livrer pour le {date}', { date: d });
    else if (rendezVous)
      base = heure === null ? t('{date} · choisissez une heure', { date: d }) : `${d} · ${o.heure(heure)} – ${o.heure(heure + (p.duree_minutes ?? 60))}`;
    else if (periode === 'periode') base = fin ? t('du {debut} au {fin}', { debut: d, fin: o.dateCourte(fin) }) : t('{date} · choisissez la fin', { date: d });
    else base = t('{date} · journée entière', { date: d });
    if (serie) {
      const f = frequences.find((x) => x.v === serie.frequence)!.l.toLowerCase();
      base += ` · ${t('{frequence}, {n} fois', { frequence: f, n: serie.occurrences })}`;
    }
    return base;
  }

  async function envoyer() {
    setErreur(null);
    const date = urgence ? iso(new Date()) : debut;
    if (!date) return setErreur(livraison ? t('Choisissez la date de livraison.') : t('Choisissez une date.'));
    let type: TypeCreneau = 'journee';
    let creneau: { heure_debut?: string; duree_heures?: number; date_fin?: string } = {};
    if (!urgence && rendezVous) {
      if (heure === null) return setErreur(t('Choisissez une heure.'));
      type = 'horaire';
      creneau = { heure_debut: hhmm(heure), duree_heures: (p.duree_minutes ?? 60) / 60 };
    } else if (!urgence && !livraison && periode === 'periode') {
      if (!fin) return setErreur(t('Choisissez la date de fin.'));
      type = 'periode';
      creneau = { date_fin: fin };
    }
    for (const q of questions) {
      if (q.requis && q.type !== 'photos' && !reponses[q.cle]?.trim()) return setErreur(t('Répondez à « {libelle} ».', { libelle: o.modele(q.libelle) }));
    }
    if (demandeQuantite && !Number(quantite)) return setErreur(t('Indiquez : {quoi}.', { quoi: libelleQuantite.toLowerCase() }));

    const envoyees = { ...reponses };
    if (livraison) for (const q of p.champs) if (q.type === 'date') envoyees[q.cle] = o.dateCourte(date);
    const lieu = p.champs.find((q) => q.type === 'lieu' && envoyees[q.cle]);
    const personnes = p.champs.find((q) => ['nb_invites', 'nb_personnes'].includes(q.cle) && envoyees[q.cle]);

    setEnvoi(true);
    const { data, error } = await supabaseNavigateur()
      .from('reservations')
      .insert({
        prestataire_id: prestataireId,
        client_id: clientId,
        // Demande libre (fiche sans prestation) : aucune prestation rattachée.
        prestation_id: p.id || null,
        date_evenement: date,
        type_creneau: type,
        ...creneau,
        urgence,
        reponses: envoyees,
        options_choisies: Object.entries(options).map(([id, n]) => ({ id, quantite: n })),
        quantite: demandeQuantite ? Number(quantite) : null,
        lieu: lieu ? envoyees[lieu.cle].slice(0, 200) : null,
        zone: zone.trim() || null,
        partage_adresse: partageAdresse,
        nb_personnes: personnes ? Number(envoyees[personnes.cle]) || null : null,
        message: message.trim() || null,
        serie_frequence: serie?.frequence ?? null,
        serie_occurrences: serie?.occurrences ?? null,
      })
      .select('conversation_id')
      .single();
    setEnvoi(false);

    if (error) {
      if (error.hint === 'creneau_indisponible') setRecharge((r) => r + 1);
      const erreurs: Record<string, string> = {
        creneau_indisponible: t('Ce créneau vient d’être pris. Choisissez-en un autre.'),
        trop_de_demandes: t('Vous avez déjà trois demandes en attente chez ce prestataire. Attendez sa réponse avant d’en envoyer une autre.'),
        prestation_invalide: t('Cette prestation n’est plus proposée. Revenez à la fiche du prestataire.'),
        option_invalide: t('Une option n’est plus proposée. Retirez-la, puis réessayez.'),
        urgence_non_proposee: t('Ce prestataire n’intervient pas en urgence pour cette prestation.'),
        serie_non_proposee: t('Cette prestation ne se réserve pas en série.'),
        bloque: t('Ce prestataire n’est pas joignable.'),
        propre_fiche: t('Vous ne pouvez pas réserver votre propre fiche.'),
        reponse_manquante: t('Répondez à « {libelle} ».', { libelle: o.modele(error.message.replace(/^Réponse manquante : /, '')) }),
        serie_indisponible: t('Le prestataire n’est pas libre le {date}. Choisissez un autre jour, ou moins de répétitions.', {
          date: error.message.match(/\d{2}\/\d{2}\/\d{4}/)?.[0] ?? '',
        }),
      };
      return setErreur((error.hint && erreurs[error.hint]) || t('Demande non envoyée. Vérifiez votre connexion, puis réessayez.'));
    }
    evenement('reservation_envoyee');
    router.push(`/messages/${data.conversation_id}`);
  }

  const recap = recapitulatif();

  return (
    <div className="deux-colonnes">
      <div className="pile large">
        <div className="pile">
          <h1>{o.catalogue(p.titre)}</h1>
          <p className="secondaire">{[prixAffiche(o, p), dureeAffichee(o, p.duree_minutes)].filter(Boolean).join(' · ')}</p>
          {p.description ? <p className="secondaire">{p.description}</p> : null}
        </div>

        {p.accepte_urgence ? (
          <label className="carte bascule">
            <div>
              <strong>{t('C’est urgent')}</strong>
              <p className="tertiaire">{t('Pas de date à choisir : le prestataire vous répond dès que possible.')}</p>
            </div>
            <input type="checkbox" checked={urgence} onChange={(e) => setUrgence(e.target.checked)} />
          </label>
        ) : null}

        {!urgence ? (
          <section className="pile">
            <h2>
              {livraison ? t('Pour quand ?') : rendezVous ? t('Quel jour ?') : t('Quelle date ?')}
              <Mention requis />
            </h2>
            {!livraison && !rendezVous ? (
              <div className="puces">
                {(['journee', 'periode'] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    className="puce"
                    aria-pressed={periode === v}
                    onClick={() => {
                      setPeriode(v);
                      setFin(null);
                    }}
                  >
                    {v === 'journee' ? t('Une journée') : t('Plusieurs jours')}
                  </button>
                ))}
              </div>
            ) : null}
            <Calendrier
              prestataireId={prestataireId}
              depart={date}
              debut={debut}
              fin={fin}
              onChoisir={choisir}
              onJours={(j) => setJours((x) => ({ ...x, ...j }))}
              toutSelectionnable={livraison}
              recharge={recharge}
            />
            {rendezVous && debut ? (
              heures.length ? (
                <div className="puces">
                  {heures.map((h) => (
                    <button key={h} type="button" className="puce chiffres" aria-pressed={h === heure} onClick={() => setHeure(h)}>
                      {o.heure(h)}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="secondaire">
                  {t('Plus de créneau de {duree} libre ce jour-là. Choisissez un autre jour.', { duree: dureeAffichee(o, p.duree_minutes) ?? '' })}
                </p>
              )
            ) : null}
          </section>
        ) : null}

        {serieOuverte ? (
          <section className="pile">
            <h2>{t('Répéter')}</h2>
            <div className="puces">
              <button type="button" className="puce" aria-pressed={repetition === null} onClick={() => setRepetition(null)}>
                {t('Une fois')}
              </button>
              {frequences.map((f) => (
                <button key={f.v} type="button" className="puce" aria-pressed={repetition === f.v} onClick={() => setRepetition(f.v)}>
                  {f.l}
                </button>
              ))}
            </div>
            {repetition ? (
              <>
                <p className="secondaire petit">{t('Combien de fois, en comptant la première ?')}</p>
                <div className="puces">
                  {[2, 4, 6, 8, 12].map((n) => (
                    <button key={n} type="button" className="puce" aria-pressed={fois === n} onClick={() => setFois(n)}>
                      {t('{n} fois', { n })}
                    </button>
                  ))}
                </div>
              </>
            ) : null}
          </section>
        ) : null}

        {questions.length || demandeQuantite ? (
          <section className="pile large">
            <h2>{t('Votre besoin')}</h2>
            {demandeQuantite ? (
              <label className="champ">
                <span>
                  {libelleQuantite}
                  <Mention requis />
                </span>
                <input inputMode="numeric" maxLength={5} value={quantite} aria-required onChange={(e) => setQuantite(e.target.value.replace(/\D/g, ''))} />
              </label>
            ) : null}
            {questions.map((q) => (
              <Fragment key={q.cle}>
                <Question champ={q} valeur={reponses[q.cle] ?? ''} onChange={(v) => setReponses((r) => ({ ...r, [q.cle]: v }))} />
                {/* D4 : la zone et le partage suivent la question du lieu, pas les options. */}
                {q.cle === premierLieu ? (
                  <div className="pile">
                    <label className="champ">
                      <span>
                        {t('Quartier ou commune')}
                        <Mention requis={false} />
                      </span>
                      <input value={zone} maxLength={120} placeholder={t('Ex. : Mermoz, Pikine, Thiès')} onChange={(e) => setZone(e.target.value)} />
                    </label>
                    <label className="bascule">
                      <input type="checkbox" checked={partageAdresse} onChange={(e) => setPartageAdresse(e.target.checked)} />
                      <span>
                        {t('Partager mon adresse dès la demande')}
                        <span className="tertiaire petit" style={{ display: 'block' }}>
                          {partageAdresse
                            ? t('Le prestataire voit votre adresse précise dès maintenant.')
                            : t('Le prestataire voit le quartier ; l’adresse précise lui est donnée à la confirmation.')}
                        </span>
                      </span>
                    </label>
                  </div>
                ) : null}
              </Fragment>
            ))}
          </section>
        ) : null}

        {p.prestation_options.length ? (
          <section className="pile">
            <h2>{t('Options')}</h2>
            {p.prestation_options.map((x) => (
              <label key={x.id} className="carte bascule">
                <div>
                  {o.modele(x.libelle)}
                  <p className="laiton petit chiffres">+ {fcfa(x.prix_fcfa)}</p>
                </div>
                {options[x.id] && x.quantite_max > 1 ? (
                  <input
                    className="saisie"
                    type="number"
                    min={1}
                    max={x.quantite_max}
                    value={options[x.id]}
                    style={{ width: 80 }}
                    onChange={(e) => setOptions((s) => ({ ...s, [x.id]: Math.min(x.quantite_max, Math.max(1, Number(e.target.value) || 1)) }))}
                  />
                ) : null}
                <input
                  type="checkbox"
                  checked={Boolean(options[x.id])}
                  onChange={() =>
                    setOptions((s) => {
                      const suite = { ...s };
                      if (suite[x.id]) delete suite[x.id];
                      else suite[x.id] = 1;
                      return suite;
                    })
                  }
                />
              </label>
            ))}
          </section>
        ) : null}

        <label className="champ">
          <span>
            {t('Message')}
            <Mention requis={false} />
          </span>
          <textarea value={message} maxLength={2000} placeholder={t('Tout ce qui peut aider le prestataire')} onChange={(e) => setMessage(e.target.value)} />
        </label>
      </div>

      <aside className="carte" style={{ position: 'sticky', top: 84 }}>
        <span className="titre-section">{t('Votre demande')}</span>
        <p>{recap ?? t('Choisissez une date.')}</p>
        {estimation ? (
          <p className="laiton chiffres">
            {serie ? t('Estimation : {prix} par date', { prix: estimation }) : t('Estimation : {prix}', { prix: estimation })}
          </p>
        ) : null}
        {erreur ? <p className="erreur" role="alert">{erreur}</p> : null}
        <button type="button" className="bouton plein large" disabled={envoi} onClick={envoyer}>
          {urgence ? t('Envoyer la demande urgente') : actionDe(o, p.mecanique)}
        </button>
        <p className="tertiaire">{t('Elle ouvre la conversation avec le prestataire.')}</p>
      </aside>
    </div>
  );
}
