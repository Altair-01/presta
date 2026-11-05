'use client';
import { use, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { User } from '@supabase/supabase-js';
import type { ChampDemande, FormeTemps, GabaritMetier, Mecanique, PrestationAvecOptions, ReglePrix } from '@presta/types';
import { optionPrestation as schemaOption, prestation as schemaPrestation } from '@presta/schemas';
import { supabaseNavigateur } from '@/lib/supabase/client';
import { libelleRegle } from '@/lib/outils';
import { Connecte } from '@/components/Connecte';
import { useOutils } from '@/components/Langue';
import { Chargement } from '@/components/Chargement';
import { ErreurChargement } from '@/components/ErreurChargement';
import Link from 'next/link';
import { useModifications } from '@/lib/client/useModifications';
import { AbandonModifications } from '@/components/AbandonModifications';

type Option = { id?: string; libelle: string; prix: string };
const FORMES: FormeTemps[] = ['creneau', 'journee', 'delai'];
const REGLES: ReglePrix[] = ['fixe', 'unite', 'heure', 'fourchette', 'devis'];
const nombre = (s: string) => (s.trim() === '' ? undefined : Number(s.replace(/\D/g, '')));

function Editeur({ id, moi }: { id: string; moi: User }) {
  const o = useOutils();
  const { t } = o;
  const router = useRouter();
  const supabase = supabaseNavigateur();
  const nouvelle = id === 'nouvelle';
  const [ficheId, setFicheId] = useState<string | null | undefined>(undefined);
  const [titre, setTitre] = useState('');
  const [description, setDescription] = useState('');
  const [mecanique, setMecanique] = useState<Mecanique>('demande');
  const [forme, setForme] = useState<FormeTemps>('journee');
  const [urgence, setUrgence] = useState(false);
  const [recurrence, setRecurrence] = useState(false);
  const [regle, setRegle] = useState<ReglePrix>('fixe');
  const [prix, setPrix] = useState('');
  const [prixMax, setPrixMax] = useState('');
  const [unite, setUnite] = useState('');
  const [duree, setDuree] = useState('');
  const [actif, setActif] = useState(true);
  const [champs, setChamps] = useState<ChampDemande[]>([]);
  const [options, setOptions] = useState<Option[]>([]);
  const [idsInitiaux, setIdsInitiaux] = useState<string[]>([]);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  // Lecture ratée, ou prestation qui n'existe pas : jamais un formulaire vide
  // qu'on prendrait pour une nouvelle prestation.
  const [etat, setEtat] = useState<'ok' | 'echec' | 'introuvable'>('ok');
  const [essai, setEssai] = useState(0);
  const [chargement, setChargement] = useState(true);
  const idEnregistre = useRef<string | null>(nouvelle ? null : id);
  const modifications = useModifications(JSON.stringify([titre, description, mecanique, forme, urgence, recurrence, regle, prix, prixMax, unite, duree, actif, champs, options]),
    !chargement && !!ficheId && etat === 'ok');

  useEffect(() => {
    setChargement(true);
    (async () => {
      setEtat('ok');
      const { data: fiche, error: eFiche } = await supabase.from('prestataires').select('id, category_id').eq('profil_id', moi.id).maybeSingle();
      if (eFiche) return setEtat('echec');
      setFicheId(fiche?.id ?? null);
      if (!fiche) return;
      if (!nouvelle) {
        const { data, error } = await supabase.from('prestations').select('*, prestation_options(*)').eq('id', id).maybeSingle();
        if (error) return setEtat('echec');
        const p = data as unknown as PrestationAvecOptions | null;
        if (!p) return setEtat('introuvable');
        setTitre(p.titre);
        setDescription(p.description ?? '');
        setMecanique(p.mecanique);
        setForme(p.forme);
        setUrgence(p.accepte_urgence);
        setRecurrence(p.accepte_recurrence);
        setRegle(p.regle_prix);
        setPrix(p.prix_fcfa === null ? '' : String(p.prix_fcfa));
        setPrixMax(p.prix_max_fcfa === null ? '' : String(p.prix_max_fcfa));
        setUnite(p.unite ?? '');
        setDuree(p.duree_minutes === null ? '' : String(p.duree_minutes));
        setActif(p.actif);
        setChamps(p.champs ?? []);
        const opts = [...p.prestation_options].sort((a, b) => a.ordre - b.ordre);
        setOptions(opts.map((x) => ({ id: x.id, libelle: x.libelle, prix: String(x.prix_fcfa) })));
        setIdsInitiaux(opts.map((x) => x.id));
      } else {
        // Nouvelle prestation : le gabarit du métier la pré-remplit.
        const { data } = await supabase.from('categories').select('gabarit').eq('id', fiche.category_id).maybeSingle();
        const g = data?.gabarit as GabaritMetier | undefined;
        if (g?.mecanique) {
          setMecanique(g.mecanique);
          setForme(FORMES.includes(g.forme) ? g.forme : 'journee');
          setUrgence(g.accepte_urgence);
          setRecurrence(g.forme === 'recurrence');
          setRegle(g.regle_prix);
          setUnite(g.unite ?? '');
          setDuree(g.duree_minutes ? String(g.duree_minutes) : '');
          setChamps(g.champs);
          setOptions(g.options.map((x) => ({ libelle: x.libelle, prix: String(x.prix_fcfa) })));
        }
      }
    })().catch(() => setEtat('echec')).finally(() => setChargement(false));
  }, [supabase, moi.id, id, nouvelle, essai]);

  async function enregistrer() {
    if (!ficheId || envoi) return;
    setErreur(null);
    const saisie = schemaPrestation.safeParse({
      titre,
      description: description.trim() || undefined,
      mecanique,
      forme,
      accepte_urgence: urgence,
      accepte_recurrence: forme !== 'delai' && recurrence,
      regle_prix: regle,
      prix_fcfa: nombre(prix),
      prix_max_fcfa: regle === 'fourchette' ? nombre(prixMax) : undefined,
      unite: regle === 'unite' ? unite.trim() || undefined : undefined,
      duree_minutes: forme === 'creneau' ? nombre(duree) : undefined,
      actif,
    });
    if (!saisie.success) return setErreur(t(saisie.error.issues[0].message));
    const valides = [];
    for (const [i, x] of options.entries()) {
      const r = schemaOption.safeParse({ libelle: x.libelle, prix_fcfa: nombre(x.prix) ?? 0 });
      if (!r.success) return setErreur(t('Option {n} : {message}', { n: i + 1, message: t(r.error.issues[0].message) }));
      valides.push({ id: x.id, ...r.data, ordre: i });
    }
    setEnvoi(true);
    try {
    const valeurs = {
      ...saisie.data,
      description: saisie.data.description ?? null,
      prix_fcfa: saisie.data.prix_fcfa ?? null,
      prix_max_fcfa: saisie.data.prix_max_fcfa ?? null,
      unite: saisie.data.unite ?? null,
      duree_minutes: saisie.data.duree_minutes ?? null,
      champs,
    };
    const resultat = idEnregistre.current
      ? await supabase.from('prestations').update(valeurs).eq('id', idEnregistre.current).select('id').single()
      : await supabase.from('prestations').insert({ ...valeurs, prestataire_id: ficheId }).select('id').single();
    if (resultat.error || !resultat.data) {
      setEnvoi(false);
      return setErreur(
        resultat.error?.hint === 'trop_de_prestations' ? t('Trente prestations au plus par fiche.') : t('Prestation non enregistrée. Vérifiez votre connexion, puis réessayez.'),
      );
    }
    const pid = resultat.data.id;
    idEnregistre.current = pid;
    const gardees = new Set(valides.map((x) => x.id).filter(Boolean));
    const retirees = idsInitiaux.filter((x) => !gardees.has(x));
    const [retrait, ajouts] = await Promise.all([
      retirees.length ? supabase.from('prestation_options').delete().in('id', retirees) : null,
      Promise.all(valides.map(({ id: idOption, ...x }) =>
        idOption ? supabase.from('prestation_options').update(x).eq('id', idOption).select('id').single() : supabase.from('prestation_options').insert({ ...x, prestation_id: pid }).select('id').single(),
      )),
    ]);
    // Après un succès partiel, Réessayer modifie la même prestation et les options déjà créées.
    const nouvellesOptions = options.map((x, i) => ({ ...x, id: ajouts[i].data?.id ?? x.id }));
    setOptions(nouvellesOptions);
    setIdsInitiaux([...new Set([...(retrait?.error ? idsInitiaux : idsInitiaux.filter((x) => !retirees.includes(x))), ...nouvellesOptions.flatMap((x) => x.id ? [x.id] : [])])]);
    setEnvoi(false);
    if (retrait?.error || ajouts.some((r) => r.error)) return setErreur(t('Prestation enregistrée, mais certaines options non. Réessayez.'));
    modifications.accepter();
    router.push('/espace/prestations');
    } catch { setErreur(t('Prestation non enregistrée. Vérifiez votre connexion, puis réessayez.')); }
    finally { setEnvoi(false); }
  }

  async function supprimer() {
    if (nouvelle || !confirm(`${t('Supprimer cette prestation ?')}\n${t('Elle disparaîtra de votre fiche. Les demandes déjà reçues sont conservées.')}`)) return;
    const { error } = await supabase.from('prestations').delete().eq('id', id);
    if (error) return setErreur(t('Suppression impossible. Réessayez.'));
    router.push('/espace/prestations');
  }

  if (etat === 'echec') {
    return (
      <div className="page etroite">
        <ErreurChargement onReessayer={() => setEssai((n) => n + 1)} />
      </div>
    );
  }
  if (chargement || ficheId === undefined) return <Chargement />;
  // Sans fiche, « Enregistrer » ne pouvait rien faire : on le dit avant la saisie.
  if (ficheId === null) {
    return (
      <div className="page etroite vide">
        <h2>{t('Créez d’abord votre fiche')}</h2>
        <p>{t('Une prestation se rattache à votre fiche prestataire.')}</p>
        <Link className="bouton vide" href="/espace/fiche">
          {t('Créer ma fiche')}
        </Link>
      </div>
    );
  }
  if (etat === 'introuvable') {
    return (
      <div className="page etroite vide">
        <h2>{t('Prestation introuvable')}</h2>
        <Link className="bouton vide" href="/espace/prestations">
          {t('Mes prestations')}
        </Link>
      </div>
    );
  }
  const mecaniques: { v: Mecanique; l: string; aide: string }[] = [
    { v: 'instantanee', l: t('Directe'), aide: t('Le client choisit un créneau libre et réserve aussitôt, sans attendre votre accord.') },
    { v: 'demande', l: t('Sur demande'), aide: t('Le client propose une date ; vous acceptez ou refusez.') },
    { v: 'devis', l: t('Sur devis'), aide: t('Le client décrit son besoin ; vous lui proposez un prix.') },
  ];
  const formes: Record<string, string> = { creneau: t('Rendez-vous'), journee: t('À la journée'), delai: t('À livrer') };

  return (
    <div className="page etroite">
      <Link href="/espace">← {t('Préparation de votre activité')}</Link>
      <fieldset className="formulaire-activite" disabled={envoi}>
      <legend className="visuellement-cache">{t('Prestation')}</legend>
      <h1>{nouvelle ? t('Nouvelle prestation') : titre || t('Prestation')}</h1>
      <label className="champ">
        {t('Titre')}
        <input value={titre} maxLength={80} placeholder={t('Coupe homme, shooting mariage…')} onChange={(e) => setTitre(e.target.value)} />
      </label>
      <label className="champ">
        {t('Description')}
        <textarea value={description} maxLength={1000} placeholder={t('Ce qui est compris, ce qui ne l’est pas')} onChange={(e) => setDescription(e.target.value)} />
      </label>

      <section className="pile">
        <h2>{t('Comment le client réserve')}</h2>
        <div className="puces">
          {mecaniques.map((m) => (
            <button key={m.v} type="button" className="puce" aria-pressed={mecanique === m.v} onClick={() => setMecanique(m.v)}>
              {m.l}
            </button>
          ))}
        </div>
        <p className="tertiaire">{mecaniques.find((m) => m.v === mecanique)?.aide}</p>
      </section>

      <section className="pile">
        <h2>{t('Déroulement')}</h2>
        <div className="puces">
          {FORMES.map((f) => (
            <button key={f} type="button" className="puce" aria-pressed={forme === f} onClick={() => setForme(f)}>
              {formes[f]}
            </button>
          ))}
        </div>
        {forme === 'creneau' ? (
          <label className="champ">
            {t('Durée du rendez-vous (minutes)')}
            <input inputMode="numeric" value={duree} placeholder="60" onChange={(e) => setDuree(e.target.value.replace(/\D/g, ''))} />
          </label>
        ) : null}
        <label className="bascule">
          <div>
            {t('J’interviens en urgence')}
            <p className="tertiaire">{t('Vous apparaîtrez aux clients qui cherchent quelqu’un tout de suite.')}</p>
          </div>
          <input type="checkbox" checked={urgence} onChange={(e) => setUrgence(e.target.checked)} />
        </label>
        {forme !== 'delai' ? (
          <label className="bascule">
            <div>
              {t('Réservable en série')}
              <p className="tertiaire">{t('Le client réserve plusieurs dates d’un coup : chaque semaine, toutes les deux semaines ou chaque mois.')}</p>
            </div>
            <input type="checkbox" checked={recurrence} onChange={(e) => setRecurrence(e.target.checked)} />
          </label>
        ) : null}
      </section>

      <section className="pile">
        <h2>{t('Prix')}</h2>
        <div className="puces">
          {REGLES.map((r) => (
            <button key={r} type="button" className="puce" aria-pressed={regle === r} onClick={() => setRegle(r)}>
              {libelleRegle(o, r)}
            </button>
          ))}
        </div>
        <div className="ligne" style={{ alignItems: 'start' }}>
          <label className="champ" style={{ flex: 1 }}>
            {regle === 'fourchette' ? t('Au plus bas (FCFA)') : regle === 'devis' ? t('À partir de (FCFA), facultatif') : t('Prix (FCFA)')}
            <input inputMode="numeric" value={prix} onChange={(e) => setPrix(e.target.value.replace(/\D/g, ''))} />
          </label>
          {regle === 'fourchette' ? (
            <label className="champ" style={{ flex: 1 }}>
              {t('Au plus haut (FCFA)')}
              <input inputMode="numeric" value={prixMax} onChange={(e) => setPrixMax(e.target.value.replace(/\D/g, ''))} />
            </label>
          ) : null}
          {regle === 'unite' ? (
            <label className="champ" style={{ flex: 1 }}>
              {t('Par…')}
              <input value={unite} maxLength={30} placeholder={t('personne, article, jour')} onChange={(e) => setUnite(e.target.value)} />
            </label>
          ) : null}
        </div>
      </section>

      <section className="pile">
        <h2>{t('Options')}</h2>
        <p className="tertiaire">{t('Ce que le client peut ajouter : un album, un soin, une livraison.')}</p>
        {options.map((x, i) => (
          <div key={i} className="ligne" style={{ flexWrap: 'nowrap' }}>
            <input className="saisie" value={x.libelle} placeholder={t('Nom de l’option')} onChange={(e) => setOptions((s) => s.map((y, j) => (j === i ? { ...y, libelle: e.target.value } : y)))} />
            <input
              className="saisie"
              inputMode="numeric"
              value={x.prix}
              placeholder={t('Prix en FCFA')}
              style={{ maxWidth: 160 }}
              onChange={(e) => setOptions((s) => s.map((y, j) => (j === i ? { ...y, prix: e.target.value.replace(/\D/g, '') } : y)))}
            />
            <button type="button" className="bouton discret" aria-label={t('Retirer l’option {nom}', { nom: x.libelle || i + 1 })} onClick={() => setOptions((s) => s.filter((_, j) => j !== i))}>
              ✕
            </button>
          </div>
        ))}
        {options.length < 15 ? (
          <button type="button" className="bouton discret" style={{ justifySelf: 'start' }} onClick={() => setOptions((s) => [...s, { libelle: '', prix: '' }])}>
            + {t('Ajouter une option')}
          </button>
        ) : null}
      </section>

      <label className="bascule carte">
        <div>
          {t('Visible sur ma fiche')}
          <p className="tertiaire">{t('Masquée, elle reste enregistrée mais les clients ne la voient plus.')}</p>
        </div>
        <input type="checkbox" checked={actif} onChange={(e) => setActif(e.target.checked)} />
      </label>

      {erreur ? <p className="erreur" role="alert">{erreur}</p> : null}
      {modifications.modifie ? <p className="secondaire" role="status">{t('Modifications non enregistrées.')}</p> : null}
      <div className="ligne">
        <button className="bouton plein" disabled={envoi} onClick={enregistrer}>
          {t('Enregistrer')}
        </button>
        {!nouvelle ? (
          <button className="bouton discret" style={{ color: 'var(--erreur)' }} onClick={supprimer}>
            {t('Supprimer la prestation')}
          </button>
        ) : null}
      </div>
      </fieldset>
      <AbandonModifications etat={modifications} />
    </div>
  );
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <Connecte>{(moi) => <Editeur key={JSON.stringify([id, moi.id])} id={id} moi={moi} />}</Connecte>;
}
