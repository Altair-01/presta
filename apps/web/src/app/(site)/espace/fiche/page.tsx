'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { User } from '@supabase/supabase-js';
import type { Prestataire } from '@presta/types';
import { fichePrestataire } from '@presta/schemas';
import { supabaseNavigateur } from '@/lib/supabase/client';
import { normaliserImage } from '@/lib/client/medias';
import { cheminVignette, cheminVignetteWebp, cheminsVignettes, COTE_VIGNETTE, MARQUE_WEBP } from '@/lib/vignettes';
import { Visionneuse } from '@/components/Visionneuse';
import { Connecte } from '@/components/Connecte';
import { useOutils } from '@/components/Langue';
import { Chargement } from '@/components/Chargement';
import { ErreurChargement } from '@/components/ErreurChargement';
import { useModifications } from '@/lib/client/useModifications';
import { AbandonModifications } from '@/components/AbandonModifications';

const PHOTOS_MAX = 10;
const MARQUE = '/object/public/fiches/';
const cheminDe = (url: string) => (url.includes(MARQUE) ? url.slice(url.indexOf(MARQUE) + MARQUE.length) : null);
const sansAccent = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
type Categorie = { id: string; label: string; parent_id: string | null; slug: string | null };

function Formulaire({ moi }: { moi: User }) {
  const o = useOutils();
  const { t } = o;
  const router = useRouter();
  const supabase = supabaseNavigateur();
  const [fiche, setFiche] = useState<Prestataire | null | undefined>(undefined);
  const [categories, setCategories] = useState<Categorie[]>([]);
  const [regions, setRegions] = useState<{ code: string; nom: string }[]>([]);
  const [nom, setNom] = useState('');
  const [metierId, setMetierId] = useState<string | null>(null);
  const [metierLibre, setMetierLibre] = useState('');
  const [recherche, setRecherche] = useState('');
  const [region, setRegion] = useState('dakar');
  const [ville, setVille] = useState('');
  const [quartier, setQuartier] = useState('');
  const [description, setDescription] = useState('');
  const [tarif, setTarif] = useState('');
  const [zones, setZones] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [envoiPhotos, setEnvoiPhotos] = useState<{ fait: number; total: number } | null>(null);
  const [vue, setVue] = useState<number | null>(null);
  // Lecture ratée : surtout pas le formulaire « Créer ma fiche », qui ferait
  // croire au prestataire que sa fiche a disparu.
  const [echec, setEchec] = useState(false);
  const [essai, setEssai] = useState(0);
  const fichier = useRef<HTMLInputElement>(null);
  const modifications = useModifications(JSON.stringify([nom, metierId, metierLibre, region, ville, quartier, description, tarif, zones, photos]), fiche !== undefined);

  // Ménage du stockage. Une photo déjà publiée n'est effacée qu'une fois la
  // fiche enregistrée sans elle : jusque-là, la fiche en ligne la montre
  // encore. Une photo envoyée puis retirée avant l'enregistrement n'a jamais
  // été publiée : on l'efface aussitôt. Rien ne s'efface en quittant la page —
  // un rechargement ou un retour arrière ne doit jamais coûter une photo.
  const enLigne = useRef<string[]>([]);
  const effacer = useCallback(
    (urls: string[]) => {
      const chemins = urls.map(cheminDe).filter((c): c is string => !!c);
      const vignettes = chemins.flatMap(cheminsVignettes);
      if (chemins.length) void supabase.storage.from('fiches').remove([...chemins, ...vignettes]);
    },
    [supabase],
  );

  useEffect(() => {
    Promise.all([
      supabase.from('prestataires').select('*').eq('profil_id', moi.id).maybeSingle(),
      supabase.from('categories').select('id, label, parent_id, slug').order('sort_order'),
      supabase.from('regions').select('code, nom').order('sort_order'),
    ]).then(([f, c, r]) => {
      if (f.error || c.error || r.error) return setEchec(true);
      setEchec(false);
      const p = f.data as Prestataire | null;
      setFiche(p);
      setCategories((c.data ?? []) as Categorie[]);
      setRegions(r.data ?? []);
      if (p) {
        setNom(p.nom_entreprise);
        setMetierId(p.category_id);
        setMetierLibre(p.metier_libre ?? '');
        setRegion(p.region);
        setVille(p.ville ?? '');
        setQuartier(p.quartier ?? '');
        setDescription(p.description ?? '');
        setTarif(p.a_partir_de_fcfa !== null ? String(p.a_partir_de_fcfa) : '');
        setZones((p.zones_intervention ?? []).join(', '));
        setPhotos(p.photos ?? []);
        enLigne.current = p.photos ?? [];
      }
    });
  }, [supabase, moi.id, essai]);

  const familles = useMemo(() => new Map(categories.filter((c) => !c.parent_id).map((c) => [c.id, c.label])), [categories]);
  const metiers = categories.filter((c) => c.parent_id);
  const choisi = metiers.find((m) => m.id === metierId);
  // « Autre métier » (un par famille) : le prestataire nomme lui-même son métier.
  const estAutre = (m?: { slug?: string | null }) => !!m?.slug?.startsWith('autre-');
  const libelleMetier = (m: Categorie) =>
    estAutre(m) ? t('Autre métier · {famille}', { famille: o.catalogue(familles.get(m.parent_id!)) }) : o.catalogue(m.label);
  const terme = sansAccent(recherche.trim());
  const trouves = terme.length >= 2 ? metiers.filter((m) => sansAccent(libelleMetier(m)).includes(terme)).slice(0, 8) : [];
  // Rien dans le catalogue : « Autre métier » dans chaque famille, à nommer ensuite.
  const suggestions = terme.length >= 2 && !trouves.length ? metiers.filter((m) => estAutre(m)) : trouves;

  /** Une photo : convertie en JPEG, entière. Renvoie son URL publique, ou l'erreur à afficher. */
  async function envoyerPhoto(f: File): Promise<{ url: string } | { erreur: string }> {
    const image = await normaliserImage(f).catch(() => null);
    if (!image) return { erreur: t('Cette photo n’a pas pu être lue. Envoyez une photo JPEG ou PNG.') };
    if (image.size > 5 * 1024 * 1024) return { erreur: t('Photo trop lourde : 5 Mo au maximum.') };
    const nom = `${moi.id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const depot = { upsert: false, cacheControl: '31536000' } as const;
    // La vignette WebP d'abord (plus légère sur les cartes) : le nom de la photo ne porte la marque
    // que si elle est bien déposée. Un navigateur qui n'écrit pas le WebP (Safari) s'en passe.
    const legere = await normaliserImage(f, COTE_VIGNETTE, 0.75, true).catch(() => null);
    let chemin = `${nom}.jpg`;
    if (legere?.type === 'image/webp') {
      const marque = `${nom}${MARQUE_WEBP}.jpg`;
      const { error: refus } = await supabase.storage.from('fiches').upload(cheminVignetteWebp(marque)!, legere, { contentType: 'image/webp', ...depot });
      if (!refus) chemin = marque;
    }
    // Nom unique, jamais réécrit : le navigateur et le CDN peuvent la garder un an.
    const { error } = await supabase.storage.from('fiches').upload(chemin, image, { contentType: 'image/jpeg', ...depot });
    if (error) {
      const orpheline = cheminVignetteWebp(chemin);
      if (orpheline) void supabase.storage.from('fiches').remove([orpheline]);
      return { erreur: t('Envoi impossible. Vérifiez votre connexion, puis réessayez.') };
    }
    // La vignette JPEG (ANO-035), pour l'application et les navigateurs anciens ; sans elle, l'original.
    const petite = await normaliserImage(f, COTE_VIGNETTE, 0.75).catch(() => null);
    if (petite) {
      await supabase.storage
        .from('fiches')
        .upload(cheminVignette(chemin)!, petite, { contentType: 'image/jpeg', ...depot })
        .catch(() => undefined);
    }
    return { url: supabase.storage.from('fiches').getPublicUrl(chemin).data.publicUrl };
  }

  // Plusieurs photos d'un coup, envoyées l'une après l'autre.
  async function ajouterPhotos(liste: FileList | null) {
    const choisies = Array.from(liste ?? []).slice(0, PHOTOS_MAX - photos.length);
    if (fichier.current) fichier.current.value = '';
    if (!choisies.length || envoiPhotos) return;
    setErreur(null);
    for (const [i, f] of choisies.entries()) {
      setEnvoiPhotos({ fait: i, total: choisies.length });
      const resultat = await envoyerPhoto(f);
      if ('erreur' in resultat) {
        setErreur(resultat.erreur);
        break;
      }
      setPhotos((x) => [...x, resultat.url]);
    }
    setEnvoiPhotos(null);
  }

  function retirerPhoto(url: string) {
    setPhotos((x) => x.filter((p) => p !== url));
    if (!enLigne.current.includes(url)) effacer([url]);
  }

  function mettreEnCouverture(url: string) {
    setPhotos((x) => [url, ...x.filter((p) => p !== url)]);
  }

  async function enregistrer() {
    if (envoi || envoiPhotos) return;
    const saisie = fichePrestataire.safeParse({
      nom_entreprise: nom,
      category_id: metierId ?? '',
      metier_libre: estAutre(choisi) ? metierLibre : undefined,
      region,
      description: description.trim() || undefined,
      quartier: quartier.trim() || undefined,
      ville: ville.trim() || undefined,
      a_partir_de_fcfa: tarif ? Number(tarif) : undefined,
      zones_intervention: zones.split(',').map((z) => z.trim()).filter(Boolean),
      photos,
    });
    if (!saisie.success) return setErreur(t(saisie.error.issues[0].message));
    setEnvoi(true);
    setErreur(null);
    const valeurs = {
      ...saisie.data,
      description: saisie.data.description ?? null,
      quartier: saisie.data.quartier ?? null,
      ville: saisie.data.ville ?? null,
      a_partir_de_fcfa: saisie.data.a_partir_de_fcfa ?? null,
      metier_libre: saisie.data.metier_libre ?? null,
    };
    if (estAutre(choisi) && !saisie.data.metier_libre) {
      setEnvoi(false);
      return setErreur(t('Nommez votre métier'));
    }
    let erreurEnregistrement = false;
    try {
      const { error } = fiche
        ? await supabase.from('prestataires').update(valeurs).eq('id', fiche.id).select('id').single()
        : await supabase.from('prestataires').insert({ ...valeurs, profil_id: moi.id }).select('id').single();
      erreurEnregistrement = !!error;
    } catch { erreurEnregistrement = true; }
    setEnvoi(false);
    if (erreurEnregistrement) return setErreur(t('Fiche non enregistrée. Vérifiez votre connexion, puis réessayez.'));
    effacer(enLigne.current.filter((url) => !saisie.data.photos.includes(url)));
    enLigne.current = saisie.data.photos;
    modifications.accepter();
    router.push('/espace');
    router.refresh();
  }

  if (fiche === undefined && echec) {
    return (
      <div className="page etroite">
        <ErreurChargement onReessayer={() => setEssai((n) => n + 1)} />
      </div>
    );
  }
  if (fiche === undefined) return <Chargement />;

  return (
    <div className="page etroite">
      <Link href="/espace">← {t('Préparation de votre activité')}</Link>
      <fieldset className="formulaire-activite" disabled={envoi || !!envoiPhotos}>
      <legend className="visuellement-cache">{fiche ? t('Ma fiche') : t('Créer ma fiche')}</legend>
      <div className="pile">
        <h1>{fiche ? t('Ma fiche') : t('Créer ma fiche')}</h1>
        <p className="secondaire">{t('Ce que les clients voient avant de vous réserver.')}</p>
      </div>
      {fiche?.verifie ? (
        <div className="carte">
          <span className="verifie" style={{ justifySelf: 'start' }}>
            ✓ {t('Profil vérifié par l’équipe')}
          </span>
          <p className="tertiaire">
            {t('Changer votre nom d’entreprise, votre métier ou votre région remet la fiche en vérification : le badge garantit ce que l’équipe a contrôlé.')}
          </p>
        </div>
      ) : fiche ? (
        <div className="carte">
          <p className="secondaire">{t('Votre fiche sera publiée dès que l’équipe aura vérifié votre dossier : pièce d’identité et photo de vous.')}</p>
          <Link className="bouton vide petit" href="/espace/verification" style={{ justifySelf: 'start' }}>
            {t('Mon dossier de vérification')}
          </Link>
        </div>
      ) : null}

      <label className="champ">
        {t('Nom d’entreprise')}
        <input value={nom} maxLength={120} placeholder={t('Atelier Ndaari')} onChange={(e) => setNom(e.target.value)} />
      </label>

      <div className="pile">
        <span className="petit secondaire">{t('Métier')}</span>
        {choisi ? (
          <div className="ligne">
            <button type="button" className="puce" aria-pressed="true" onClick={() => setMetierId(null)}>
              {libelleMetier(choisi)}
            </button>
            <span className="tertiaire">{t('{famille} · touchez pour changer', { famille: o.catalogue(familles.get(choisi.parent_id!)) })}</span>
          </div>
        ) : (
          <>
            <input className="saisie" value={recherche} placeholder={t('Chercher votre métier')} onChange={(e) => setRecherche(e.target.value)} />
            <div className="puces">
              {suggestions.map((m) => (
                <button key={m.id} type="button" className="puce" onClick={() => setMetierId(m.id)}>
                  {libelleMetier(m)}
                </button>
              ))}
            </div>
            <p className="tertiaire petit">{t('Votre métier n’y est pas ? Tapez-le : « Autre métier » vous sera proposé dans chaque famille.')}</p>
          </>
        )}
        {estAutre(choisi) ? (
          <label className="champ">
            {t('Votre métier')}
            <input value={metierLibre} maxLength={60} placeholder={t('Designeur de chaussures')} onChange={(e) => setMetierLibre(e.target.value)} />
            <span className="tertiaire petit">{t('Il apparaît sur votre fiche et dans la recherche. L’équipe le vérifie avec votre dossier.')}</span>
          </label>
        ) : null}
      </div>

      <div className="pile">
        <span className="petit secondaire">{t('Photos ({n} / {max})', { n: photos.length, max: PHOTOS_MAX })}</span>
        <p className="tertiaire">{t('La photo de couverture apparaît dans les résultats de recherche. L’étoile en met une autre en couverture.')}</p>
        <div className="ligne" style={{ alignItems: 'flex-start' }}>
          {photos.map((url, i) => (
            <div key={url} style={{ position: 'relative', height: 96 }}>
              <button
                type="button"
                onClick={() => setVue(i)}
                aria-label={i === 0 ? t('Photo de couverture, voir en grand') : t('Photo {n}, voir en grand', { n: i + 1 })}
                style={{ padding: 0, border: 0, background: 'var(--surface)', borderRadius: 12, overflow: 'hidden', height: '100%', minWidth: 80, cursor: 'zoom-in', display: 'flex', justifyContent: 'center' }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={url} alt="" style={{ display: 'block', height: '100%', width: 'auto', maxWidth: 260, objectFit: 'contain' }} />
              </button>
              <button type="button" className="bouton discret" aria-label={t('Retirer cette photo')} style={{ position: 'absolute', top: 2, right: 2, background: 'var(--nuit)', minHeight: 28 }} onClick={() => retirerPhoto(url)}>
                ✕
              </button>
              {i === 0 ? (
                <span title={t('Couverture')} style={{ position: 'absolute', bottom: 4, left: 4, background: 'var(--nuit)', borderRadius: 999, width: 28, height: 28, display: 'grid', placeItems: 'center' }}>
                  ★
                </span>
              ) : (
                <button type="button" className="bouton discret" aria-label={t('Mettre en couverture')} title={t('Mettre en couverture')} style={{ position: 'absolute', bottom: 2, left: 2, background: 'var(--nuit)', minHeight: 28 }} onClick={() => mettreEnCouverture(url)}>
                  ☆
                </button>
              )}
            </div>
          ))}
          {photos.length < PHOTOS_MAX ? (
            <>
              <input ref={fichier} type="file" accept="image/*" multiple hidden onChange={(e) => ajouterPhotos(e.target.files)} />
              <button type="button" className="bouton vide" disabled={!!envoiPhotos} onClick={() => fichier.current?.click()}>
                {envoiPhotos
                  ? envoiPhotos.total > 1
                    ? t('Envoi {n} / {total}…', { n: envoiPhotos.fait + 1, total: envoiPhotos.total })
                    : t('Envoi…')
                  : t('Ajouter des photos')}
              </button>
            </>
          ) : null}
        </div>
        <Visionneuse photos={photos} index={vue} onFermer={() => setVue(null)} />
      </div>

      <label className="champ">
        {t('Région')}
        <select value={region} onChange={(e) => setRegion(e.target.value)}>
          {regions.map((r) => (
            <option key={r.code} value={r.code}>
              {r.nom}
            </option>
          ))}
        </select>
      </label>
      <div className="ligne" style={{ alignItems: 'start' }}>
        <label className="champ" style={{ flex: 1 }}>
          {t('Ville')}
          <input value={ville} maxLength={80} placeholder={t('Dakar')} onChange={(e) => setVille(e.target.value)} />
        </label>
        <label className="champ" style={{ flex: 1 }}>
          {t('Quartier')}
          <input value={quartier} maxLength={80} placeholder={t('Almadies')} onChange={(e) => setQuartier(e.target.value)} />
        </label>
      </div>
      <label className="champ">
        {t('Description')}
        <textarea value={description} maxLength={2000} placeholder={t('Vos réalisations, votre style, ce qui est inclus')} onChange={(e) => setDescription(e.target.value)} />
      </label>
      <label className="champ">
        {t('Tarif indicatif, à partir de (FCFA)')}
        <input inputMode="numeric" value={tarif} onChange={(e) => setTarif(e.target.value.replace(/\D/g, ''))} />
      </label>
      <label className="champ">
        {t('Zones d’intervention')}
        <input value={zones} placeholder={t('Dakar, Rufisque, Saly (séparées par des virgules)')} onChange={(e) => setZones(e.target.value)} />
      </label>
      {erreur ? <p className="erreur" role="alert">{erreur}</p> : null}
      {modifications.modifie ? <p className="secondaire" role="status">{t('Modifications non enregistrées.')}</p> : null}
      <button className="bouton plein" disabled={envoi} onClick={enregistrer} style={{ justifySelf: 'start' }}>
        {t('Enregistrer')}
      </button>
      </fieldset>
      <AbandonModifications etat={modifications} />
    </div>
  );
}

export default function Page() {
  return <Connecte>{(moi) => <Formulaire key={moi.id} moi={moi} />}</Connecte>;
}
