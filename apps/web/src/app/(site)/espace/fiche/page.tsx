'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { User } from '@supabase/supabase-js';
import type { Prestataire } from '@presta/types';
import { fichePrestataire } from '@presta/schemas';
import { supabaseNavigateur } from '@/lib/supabase/client';
import { normaliserImage } from '@/lib/client/medias';
import { Connecte } from '@/components/Connecte';
import { useOutils } from '@/components/Langue';

const PHOTOS_MAX = 10;
const sansAccent = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
type Categorie = { id: string; label: string; parent_id: string | null };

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
  const [photoEnCours, setPhotoEnCours] = useState(false);
  const fichier = useRef<HTMLInputElement>(null);

  useEffect(() => {
    Promise.all([
      supabase.from('prestataires').select('*').eq('profil_id', moi.id).maybeSingle(),
      supabase.from('categories').select('id, label, parent_id').order('sort_order'),
      supabase.from('regions').select('code, nom').order('sort_order'),
    ]).then(([f, c, r]) => {
      const p = f.data as Prestataire | null;
      setFiche(p);
      setCategories((c.data ?? []) as Categorie[]);
      setRegions(r.data ?? []);
      if (p) {
        setNom(p.nom_entreprise);
        setMetierId(p.category_id);
        setRegion(p.region);
        setVille(p.ville ?? '');
        setQuartier(p.quartier ?? '');
        setDescription(p.description ?? '');
        setTarif(p.a_partir_de_fcfa !== null ? String(p.a_partir_de_fcfa) : '');
        setZones((p.zones_intervention ?? []).join(', '));
        setPhotos(p.photos ?? []);
      }
    });
  }, [supabase, moi.id]);

  const familles = useMemo(() => new Map(categories.filter((c) => !c.parent_id).map((c) => [c.id, c.label])), [categories]);
  const metiers = categories.filter((c) => c.parent_id);
  const choisi = metiers.find((m) => m.id === metierId);
  const terme = sansAccent(recherche.trim());
  const suggestions = terme.length >= 2 ? metiers.filter((m) => sansAccent(o.catalogue(m.label)).includes(terme)).slice(0, 8) : [];

  async function ajouterPhoto(f: File | undefined) {
    if (!f || photos.length >= PHOTOS_MAX) return;
    setPhotoEnCours(true);
    setErreur(null);
    const image = await normaliserImage(f).catch(() => null);
    if (!image) {
      setPhotoEnCours(false);
      return setErreur(t('Envoi impossible.'));
    }
    if (image.size > 5 * 1024 * 1024) {
      setPhotoEnCours(false);
      return setErreur(t('Photo trop lourde : 5 Mo au maximum.'));
    }
    const chemin = `${moi.id}/${Date.now()}.jpg`;
    const { error } = await supabase.storage.from('fiches').upload(chemin, image, { contentType: 'image/jpeg', upsert: false });
    setPhotoEnCours(false);
    if (fichier.current) fichier.current.value = '';
    if (error) return setErreur(t('Envoi impossible. Vérifiez votre connexion, puis réessayez.'));
    setPhotos((x) => [...x, supabase.storage.from('fiches').getPublicUrl(chemin).data.publicUrl]);
  }

  function retirerPhoto(url: string) {
    setPhotos((x) => x.filter((p) => p !== url));
    const marque = '/object/public/fiches/';
    const i = url.indexOf(marque);
    if (i >= 0) supabase.storage.from('fiches').remove([url.slice(i + marque.length)]);
  }

  async function enregistrer() {
    const saisie = fichePrestataire.safeParse({
      nom_entreprise: nom,
      category_id: metierId ?? '',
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
    };
    const { error } = fiche
      ? await supabase.from('prestataires').update(valeurs).eq('id', fiche.id)
      : await supabase.from('prestataires').insert({ ...valeurs, profil_id: moi.id });
    setEnvoi(false);
    if (error) return setErreur(t('Fiche non enregistrée. Vérifiez votre connexion, puis réessayez.'));
    router.push(fiche ? '/espace/prestations' : '/espace/verification');
    router.refresh();
  }

  if (fiche === undefined) return <div className="page" aria-busy="true" />;

  return (
    <div className="page etroite">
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
              {o.catalogue(choisi.label)}
            </button>
            <span className="tertiaire">{t('{famille} · touchez pour changer', { famille: o.catalogue(familles.get(choisi.parent_id!)) })}</span>
          </div>
        ) : (
          <>
            <input className="saisie" value={recherche} placeholder={t('Chercher votre métier')} onChange={(e) => setRecherche(e.target.value)} />
            <div className="puces">
              {suggestions.map((m) => (
                <button key={m.id} type="button" className="puce" onClick={() => setMetierId(m.id)}>
                  {o.catalogue(m.label)}
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      <div className="pile">
        <span className="petit secondaire">{t('Photos ({n} / {max})', { n: photos.length, max: PHOTOS_MAX })}</span>
        <p className="tertiaire">{t('La première photo est celle que les clients voient dans les résultats.')}</p>
        <div className="ligne">
          {photos.map((url) => (
            <div key={url} style={{ position: 'relative' }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt="" style={{ width: 120, height: 90, objectFit: 'cover', borderRadius: 12 }} />
              <button type="button" className="bouton discret" aria-label={t('Retirer cette photo')} style={{ position: 'absolute', top: 2, right: 2, background: 'var(--nuit)', minHeight: 28 }} onClick={() => retirerPhoto(url)}>
                ✕
              </button>
            </div>
          ))}
          {photos.length < PHOTOS_MAX ? (
            <>
              <input ref={fichier} type="file" accept="image/*" hidden onChange={(e) => ajouterPhoto(e.target.files?.[0])} />
              <button type="button" className="bouton vide" disabled={photoEnCours} onClick={() => fichier.current?.click()}>
                {photoEnCours ? t('Envoi…') : t('Ajouter une photo')}
              </button>
            </>
          ) : null}
        </div>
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
      {erreur ? <p className="erreur">{erreur}</p> : null}
      <button className="bouton plein" disabled={envoi} onClick={enregistrer} style={{ justifySelf: 'start' }}>
        {t('Enregistrer')}
      </button>
    </div>
  );
}

export default function Page() {
  return <Connecte>{(moi) => <Formulaire moi={moi} />}</Connecte>;
}
