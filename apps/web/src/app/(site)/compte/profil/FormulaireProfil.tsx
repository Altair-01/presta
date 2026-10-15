'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { profilPersonnel, type ProfilPersonnel } from '@presta/schemas';
import { supabaseNavigateur } from '@/lib/supabase/client';
import { remplacerPhoto, retirerPhoto, type ErreurPhoto, type TypePhoto } from '@/lib/client/photoProfil';
import { useOutils } from '@/components/Langue';
import { useToast } from '@/components/Toasts';
import { BanniereProfil, PhotoProfil, RATIO_BANNIERE } from '../ImagesProfil';
import { Recadrage } from './Recadrage';

type Saisie = Record<keyof ProfilPersonnel, string>;
type Profil = {
  prenom: string | null;
  nom: string | null;
  nom_affichage: string | null;
  bio: string | null;
  ville: string | null;
  region: string | null;
  avatar_url: string | null;
  banniere_url: string | null;
  nom_complet: string | null;
};
const CHAMPS: (keyof Saisie)[] = ['prenom', 'nom', 'nom_affichage', 'bio', 'ville', 'region'];

/**
 * Modifier son profil : les photos s'enregistrent aussitôt (l'ancienne reste si l'envoi échoue),
 * le reste attend « Enregistrer ». Quitter la page avec une saisie en cours demande confirmation.
 */
export function FormulaireProfil({ uid, profil, regions }: { uid: string; profil: Profil; regions: { code: string; nom: string }[] }) {
  const { t } = useOutils();
  const router = useRouter();
  const toast = useToast();
  const initial = useMemo<Saisie>(
    () => Object.fromEntries(CHAMPS.map((c) => [c, profil[c] ?? ''])) as Saisie,
    [profil],
  );
  const [saisie, setSaisie] = useState<Saisie>(initial);
  const [erreur, setErreur] = useState<{ texte: string; champ?: keyof Saisie } | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [photos, setPhotos] = useState({ avatar: profil.avatar_url, banniere: profil.banniere_url });
  const [apercu, setApercu] = useState<Partial<Record<TypePhoto, string>>>({});
  const [etape, setEtape] = useState<{ type: TypePhoto; texte: string } | null>(null);
  // Photo choisie, en attente de son cadrage.
  const [aRecadrer, setARecadrer] = useState<{ type: TypePhoto; fichier: File } | null>(null);
  const entrees = { avatar: useRef<HTMLInputElement>(null), banniere: useRef<HTMLInputElement>(null) };

  const modifie = CHAMPS.some((c) => saisie[c] !== initial[c]);

  useEffect(() => {
    if (!modifie) return;
    const retenir = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', retenir);
    return () => window.removeEventListener('beforeunload', retenir);
  }, [modifie]);

  const changer = (cle: keyof Saisie) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    setSaisie((s) => ({ ...s, [cle]: e.target.value }));
    if (erreur?.champ === cle) setErreur(null);
  };

  async function enregistrer(e: React.FormEvent) {
    e.preventDefault();
    const lu = profilPersonnel.safeParse(saisie);
    if (!lu.success) {
      const p = lu.error.issues[0];
      return setErreur({ texte: t(p.message), champ: p.path[0] as keyof Saisie });
    }
    // Seuls les champs modifiés partent : rien n'est réécrit en silence.
    const changes: Partial<ProfilPersonnel> = Object.fromEntries(
      Object.entries(lu.data).filter(([cle, v]) => (initial[cle as keyof Saisie] || null) !== v),
    );
    setEnvoi(true);
    const { error } = Object.keys(changes).length
      ? await supabaseNavigateur().from('profils').update(changes).eq('id', uid)
      : { error: null };
    setEnvoi(false);
    if (error) return setErreur({ texte: t('Profil non enregistré. Vérifiez votre connexion, puis réessayez.') });
    toast(t('Profil enregistré'));
    router.push('/compte');
    router.refresh();
  }

  function annuler() {
    if (modifie && !window.confirm(t('Quitter sans enregistrer ? Vos modifications seront perdues.'))) return;
    router.push('/compte');
  }

  const messages: Record<ErreurPhoto, string> = {
    format: t('Choisissez une image (JPEG, PNG, WebP ou HEIC).'),
    taille: t('Photo trop lourde : 5 Mo au maximum.'),
    lecture: t('Cette photo n’a pas pu être lue. Essayez-en une autre (le HEIC ne s’ouvre que dans Safari).'),
    envoi: t('Envoi impossible. Vérifiez votre connexion, puis réessayez.'),
    enregistrement: t('Photo non enregistrée. Vérifiez votre connexion, puis réessayez.'),
  };

  function choisir(type: TypePhoto, fichier: File | undefined) {
    if (!fichier) return;
    setErreur(null);
    if (!fichier.type.startsWith('image/')) return setErreur({ texte: messages.format });
    setARecadrer({ type, fichier });
  }

  const annulerRecadrage = useCallback(() => setARecadrer(null), []);
  const illisible = useCallback(() => {
    setARecadrer(null);
    setErreur({ texte: t('Cette photo n’a pas pu être lue. Essayez-en une autre (le HEIC ne s’ouvre que dans Safari).') });
  }, [t]);

  async function envoyerRecadree(image: Blob) {
    if (!aRecadrer) return;
    const { type } = aRecadrer;
    setARecadrer(null);
    const fichier = new File([image], 'photo.jpg', { type: 'image/jpeg' });
    const local = URL.createObjectURL(image);
    setApercu((a) => ({ ...a, [type]: local }));
    const libelles = { preparation: t('Préparation…'), envoi: t('Envoi…'), enregistrement: t('Enregistrement…') };
    const r = await remplacerPhoto(uid, type, fichier, photos[type], (e) => setEtape({ type, texte: libelles[e] }));
    setEtape(null);
    setApercu((a) => ({ ...a, [type]: undefined }));
    URL.revokeObjectURL(local);
    if ('erreur' in r) return setErreur({ texte: messages[r.erreur] });
    setPhotos((p) => ({ ...p, [type]: r.url }));
    router.refresh();
  }

  async function retirer(type: TypePhoto) {
    setErreur(null);
    setEtape({ type, texte: t('Retrait…') });
    const ok = await retirerPhoto(uid, type, photos[type]);
    setEtape(null);
    if (!ok) return setErreur({ texte: t('Photo non retirée. Vérifiez votre connexion, puis réessayez.') });
    setPhotos((p) => ({ ...p, [type]: null }));
    router.refresh();
  }

  const nom = [saisie.prenom, saisie.nom].filter(Boolean).join(' ') || profil.nom_complet || '';
  const boutonsPhoto = (type: TypePhoto, libelle: string) => (
    <div className="ligne">
      <input
        ref={entrees[type]}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
        hidden
        onChange={(e) => {
          choisir(type, e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <button type="button" className="bouton vide petit" disabled={!!etape} onClick={() => entrees[type].current?.click()}>
        {photos[type] ? t('Changer : {quoi}', { quoi: libelle }) : t('Ajouter : {quoi}', { quoi: libelle })}
      </button>
      {photos[type] ? (
        <button type="button" className="bouton discret petit" disabled={!!etape} onClick={() => retirer(type)}>
          {t('Retirer')}
        </button>
      ) : null}
    </div>
  );

  const erreurDe = (cle: keyof Saisie) =>
    erreur?.champ === cle ? (
      <span className="erreur petit" id={`erreur-${cle}`} role="alert">
        {erreur.texte}
      </span>
    ) : null;
  const aria = (cle: keyof Saisie) => (erreur?.champ === cle ? { 'aria-invalid': true, 'aria-describedby': `erreur-${cle}` } : {});

  return (
    <form className="pile" onSubmit={enregistrer} noValidate>
      <Recadrage
        fichier={aRecadrer?.fichier ?? null}
        ratio={aRecadrer?.type === 'banniere' ? RATIO_BANNIERE : 1}
        rond={aRecadrer?.type === 'avatar'}
        coteMax={aRecadrer?.type === 'banniere' ? 2000 : 800}
        titre={aRecadrer?.type === 'banniere' ? t('Cadrer la bannière') : t('Cadrer la photo de profil')}
        onValider={envoyerRecadree}
        onAnnuler={annulerRecadrage}
        onIllisible={illisible}
      />
      <section className="carte profil-tete">
        <BanniereProfil url={apercu.banniere ?? photos.banniere} />
        <div className="profil-tete-corps pile">
          <PhotoProfil url={apercu.avatar ?? photos.avatar} nom={nom} />
          {etape ? (
            <p className="secondaire petit" role="status">
              {etape.texte}
            </p>
          ) : null}
          {boutonsPhoto('avatar', t('photo de profil'))}
          {boutonsPhoto('banniere', t('bannière'))}
          <p className="tertiaire petit">{t('JPEG, PNG, WebP ou HEIC. Vous choisissez le cadrage avant l’envoi.')}</p>
        </div>
      </section>

      <label className="champ">
        {t('Prénom')}
        {/* oxlint-disable-next-line jsx-a11y/autocomplete-valid -- given-name et family-name sont des jetons HTML valides, que la règle ne connaît pas */}
        <input value={saisie.prenom} onChange={changer('prenom')} maxLength={60} autoComplete="given-name" required {...aria('prenom')} />
        {erreurDe('prenom')}
      </label>
      <label className="champ">
        {t('Nom')}
        {/* oxlint-disable-next-line jsx-a11y/autocomplete-valid -- given-name et family-name sont des jetons HTML valides, que la règle ne connaît pas */}
        <input value={saisie.nom} onChange={changer('nom')} maxLength={60} autoComplete="family-name" required {...aria('nom')} />
        {erreurDe('nom')}
      </label>
      <label className="champ">
        {t('Nom d’affichage')}
        <input value={saisie.nom_affichage} onChange={changer('nom_affichage')} maxLength={40} {...aria('nom_affichage')} />
        <span className="tertiaire petit">{t('Facultatif. Le nom court sous lequel vous apparaissez sur votre profil.')}</span>
        {erreurDe('nom_affichage')}
      </label>
      <label className="champ">
        {t('Présentation')}
        <textarea value={saisie.bio} onChange={changer('bio')} maxLength={500} rows={4} {...aria('bio')} />
        <span className="tertiaire petit">{t('{n} / 500 caractères', { n: saisie.bio.length })}</span>
        {erreurDe('bio')}
      </label>
      <label className="champ">
        {t('Ville')}
        <input value={saisie.ville} onChange={changer('ville')} maxLength={80} autoComplete="address-level2" {...aria('ville')} />
        {erreurDe('ville')}
      </label>
      <label className="champ">
        {t('Région')}
        <select value={saisie.region} onChange={changer('region')} {...aria('region')}>
          <option value="">{t('Non précisée')}</option>
          {regions.map((r) => (
            <option key={r.code} value={r.code}>
              {r.nom}
            </option>
          ))}
        </select>
        {erreurDe('region')}
      </label>

      {erreur && !erreur.champ ? (
        <p className="erreur" role="alert">
          {erreur.texte}
        </p>
      ) : null}
      <div className="ligne">
        <button className="bouton plein" disabled={envoi || !modifie || !!etape}>
          {envoi ? t('Enregistrement…') : t('Enregistrer')}
        </button>
        <button type="button" className="bouton discret" onClick={annuler}>
          {t('Annuler')}
        </button>
      </div>
    </form>
  );
}
