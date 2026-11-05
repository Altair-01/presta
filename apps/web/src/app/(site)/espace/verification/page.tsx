'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import type { User } from '@supabase/supabase-js';
import type { PieceVerification, TypePiece, Verification } from '@presta/types';
import { supabaseNavigateur } from '@/lib/supabase/client';
import { ErreurChargement } from '@/components/ErreurChargement';
import { normaliserImage, verifierPdf, TYPE_PDF } from '@/lib/client/medias';
import { Connecte } from '@/components/Connecte';
import { Vignette } from '@/components/Vignette';
import { useOutils } from '@/components/Langue';
import { Chargement } from '@/components/Chargement';

/** Même plafond que le stockage : on refuse avant l'envoi plutôt qu'après. */
const TAILLE_MAX = 10 * 1024 * 1024;

function Dossier({ moi }: { moi: User }) {
  const o = useOutils();
  const { t } = o;
  const supabase = supabaseNavigateur();
  const [fiche, setFiche] = useState<{ id: string; verifie: boolean } | null | undefined>(undefined);
  const [verification, setVerification] = useState<Verification | null>(null);
  const [pieces, setPieces] = useState<PieceVerification[]>([]);
  const [enCours, setEnCours] = useState<TypePiece | 'envoi' | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  // Nature de la pièce déposée : l'équipe la confirme en validant.
  const [nature, setNature] = useState<string>('');
  const cible = useRef<TypePiece | null>(null);
  const fichier = useRef<HTMLInputElement>(null);

  // `pdf` : la pièce existe souvent en document scanné ; la photo de soi, elle, se prend.
  // Tout est effacé à la validation du dossier (au plus tard 30 jours après le dépôt).
  const PIECES: { type: TypePiece; titre: string; aide: string; requise: boolean; multiple?: boolean; pdf?: boolean }[] = [
    { type: 'identite_recto', titre: t('Pièce d’identité, recto'), aide: t('Carte d’identité, passeport ou permis, lisible et en entier.'), requise: true, pdf: true },
    { type: 'identite_verso', titre: t('Pièce d’identité, verso'), aide: t('Le dos de la même pièce.'), requise: true, pdf: true },
    { type: 'selfie', titre: t('Photo de vous avec la pièce'), aide: t('Votre visage et la pièce d’identité sur la même photo.'), requise: true },
    { type: 'registre', titre: t('Justificatif NINEA ou RCCM'), aide: t('Si vous en avez un : il permet à l’équipe de vérifier le numéro déclaré plus bas. Photo ou PDF.'), requise: false, pdf: true },
    { type: 'realisation', titre: t('Réalisations'), aide: t('Quelques photos de votre travail : elles aident l’équipe à valider votre métier.'), requise: false, multiple: true },
  ];

  const [echec, setEchec] = useState(false);
  const charger = useCallback(async () => {
    setEchec(false);
    const { data: f, error: eFiche } = await supabase.from('prestataires').select('id, verifie').eq('profil_id', moi.id).maybeSingle();
    if (eFiche) return setEchec(true);
    setFiche(f ?? null);
    if (!f) return;
    const [v, p] = await Promise.all([
      supabase.from('verifications').select('*').eq('prestataire_id', f.id).maybeSingle(),
      supabase.from('pieces_verification').select('*').eq('prestataire_id', f.id).order('created_at'),
    ]);
    if (v.error || p.error) return setEchec(true);
    setVerification((v.data as Verification | null) ?? null);
    setNature((v.data as { identite_piece?: string | null } | null)?.identite_piece ?? '');
    setPieces((p.data ?? []) as PieceVerification[]);
  }, [supabase, moi.id]);
  useEffect(() => {
    charger();
  }, [charger]);

  if (echec) {
    return (
      <div className="page etroite">
        <ErreurChargement onReessayer={charger} />
      </div>
    );
  }
  if (fiche === undefined) return <Chargement />;
  if (!fiche) {
    return (
      <div className="page etroite vide">
        <h2>{t('Créez d’abord votre fiche')}</h2>
        <p>{t('La vérification porte sur votre fiche : votre nom, votre métier, votre activité.')}</p>
        <Link className="bouton vide" href="/espace/fiche">
          {t('Créer ma fiche')}
        </Link>
      </div>
    );
  }

  // Le badge est l'autorité de visibilité ; un ancien dossier validé ne le rétablit pas.
  const verificationAClarifier = !fiche.verifie && verification?.statut === 'validee';
  const statut = fiche.verifie ? 'validee' : verification?.statut ?? 'brouillon';
  const modifiable = statut === 'brouillon' || statut === 'refusee';
  const complet = PIECES.filter((p) => p.requise).every((p) => pieces.some((x) => x.type === p.type)) && !!nature;
  const libelleStatut = verificationAClarifier ? t('Vérification à clarifier') : { brouillon: t('À compléter'), soumise: t('En cours d’examen'), validee: t('Vérifiée'), refusee: t('À corriger') }[statut];
  const explication = verificationAClarifier ? t('Votre fiche n’est plus vérifiée, mais votre ancien dossier reste validé. Contactez l’équipe pour connaître la suite.') : {
    brouillon: t('Déposez les pièces ci-dessous, puis envoyez votre dossier. Tant que votre fiche n’est pas vérifiée, les clients ne la voient pas.'),
    soumise: t('Dossier envoyé le {date}. L’équipe l’examine : vous serez prévenu dès que c’est fait.', {
      date: verification?.soumise_le ? new Date(verification.soumise_le).toLocaleDateString(o.locale, { day: 'numeric', month: 'long' }) : '',
    }),
    validee: t('Votre fiche est vérifiée : les clients la voient et peuvent vous réserver.'),
    refusee: t('L’équipe vous demande une correction avant de valider votre fiche.'),
  }[statut];

  /** Une pièce : photo convertie en JPEG (entière) ou PDF tel quel. Renvoie l'erreur à afficher. */
  async function deposer(f: File, type: TypePiece, fiche: { id: string }): Promise<string | null> {
    let contenu: Blob;
    let extension: string;
    if (f.type === TYPE_PDF) {
      const probleme = await verifierPdf(f, TAILLE_MAX);
      if (probleme) return probleme === 'taille' ? t('Fichier trop lourd : 10 Mo au maximum.') : t('Ce fichier n’est pas un PDF lisible.');
      [contenu, extension] = [f, 'pdf'];
    } else {
      const image = await normaliserImage(f).catch(() => null);
      if (!image) return t('Cette photo n’a pas pu être lue. Envoyez une photo JPEG ou PNG.');
      if (image.size > TAILLE_MAX) return t('Fichier trop lourd : 10 Mo au maximum.');
      [contenu, extension] = [image, 'jpg'];
    }
    const chemin = `${fiche.id}/${type}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${extension}`;
    const { error: depot } = await supabase.storage
      .from('verifications')
      .upload(chemin, contenu, { contentType: extension === 'pdf' ? TYPE_PDF : 'image/jpeg', upsert: false });
    if (depot) return t('Envoi impossible. Vérifiez votre connexion, puis réessayez.');
    const { error } = await supabase.from('pieces_verification').insert({ prestataire_id: fiche.id, type, chemin });
    if (!error) return null;
    await supabase.storage.from('verifications').remove([chemin]);
    return error.hint === 'trop_de_pieces' ? t('Dossier complet : retirez une pièce avant d’en ajouter.') : t('Pièce non enregistrée. Réessayez.');
  }

  async function ajouter(liste: FileList | null) {
    const type = cible.current;
    if (!liste?.length || !type || !fiche) return;
    setEnCours(type);
    setErreur(null);
    for (const f of Array.from(liste).slice(0, 10)) {
      const probleme = await deposer(f, type, fiche);
      if (probleme) {
        setErreur(probleme);
        break;
      }
    }
    setEnCours(null);
    if (fichier.current) fichier.current.value = '';
    charger();
  }

  async function retirer(p: PieceVerification) {
    const { error } = await supabase.from('pieces_verification').delete().eq('id', p.id);
    if (error) return setErreur(t('Pièce non retirée. Réessayez.'));
    await supabase.storage.from('verifications').remove([p.chemin]);
    charger();
  }

  async function soumettre() {
    setEnCours('envoi');
    const { error } = await supabase.rpc('soumettre_verification', { piece: nature });
    setEnCours(null);
    if (error) {
      setErreur(
        error.hint === 'pieces_manquantes'
          ? t('Il manque une pièce obligatoire.')
          : error.hint === 'deja_soumis'
            ? t('Votre dossier est déjà entre les mains de l’équipe.')
            : t('Dossier non envoyé. Vérifiez votre connexion, puis réessayez.'),
      );
    }
    charger();
  }

  return (
    <div className="page etroite">
      <Link href="/espace">← {t('Préparation de votre activité')}</Link>
      <div className="pile">
        <h1>{t('Vérification')}</h1>
        <p className="secondaire">{libelleStatut}</p>
      </div>
      <div className="carte">
        <p>{explication}</p>
        {verificationAClarifier ? <a className="bouton vide" href="mailto:contact@prestakonnect.com">{t('Contacter l’équipe')}</a> : null}
        {statut === 'refusee' && verification?.motif_refus ? <p className="laiton">{verification.motif_refus}</p> : null}
        <p className="tertiaire">
          {t('Vos pièces restent privées : seule l’équipe Presta Konnect peut les consulter. Elles sont effacées dès que l’équipe a validé votre dossier, au plus tard 30 jours après leur dépôt ; il ne reste que la mention de la vérification. Si une correction vous est demandée, rien n’est supprimé : complétez seulement ce qui manque.')}
        </p>
      </div>
      {/* Pas d'attribut « capture » : sur téléphone, il imposerait l'appareil photo
          et interdirait une pièce déjà enregistrée (photo, scan). */}
      <input ref={fichier} type="file" accept="image/*" hidden onChange={(e) => ajouter(e.target.files)} />
      <label className="champ">
        {t('Nature de la pièce d’identité')}
        <select className="saisie" value={nature} disabled={!modifiable} onChange={(e) => setNature(e.target.value)}>
          <option value="">{t('Choisir…')}</option>
          <option value="cni">{t('Carte d’identité')}</option>
          <option value="carte_cedeao">{t('Carte CEDEAO')}</option>
          <option value="passeport">{t('Passeport')}</option>
          <option value="permis">{t('Permis de conduire')}</option>
          <option value="autre">{t('Autre')}</option>
        </select>
      </label>
      {PIECES.map((p) => {
        const deposees = pieces.filter((x) => x.type === p.type);
        const peutAjouter = modifiable && (p.multiple || deposees.length === 0);
        return (
          <section key={p.type} className="pile">
            <h3>
              {p.titre}
              {p.requise ? '' : t(' · facultatif')}
            </h3>
            <p className="tertiaire">{p.aide}</p>
            {deposees.length ? (
              <div className="ligne">
                {deposees.map((x) => (
                  <Vignette key={x.id} chemin={x.chemin} onRetirer={modifiable ? () => retirer(x) : undefined} libelleRetirer={t('Retirer cette pièce')} />
                ))}
              </div>
            ) : null}
            {peutAjouter ? (
              <button
                type="button"
                className="bouton vide petit"
                style={{ justifySelf: 'start' }}
                disabled={enCours !== null}
                onClick={() => {
                  const champ = fichier.current;
                  if (!champ) return;
                  cible.current = p.type;
                  champ.accept = p.pdf ? `image/*,${TYPE_PDF}` : 'image/*';
                  champ.multiple = !!p.multiple;
                  champ.click();
                }}
              >
                {enCours === p.type
                  ? t('Envoi…')
                  : p.pdf
                    ? t('Ajouter une photo ou un PDF')
                    : p.multiple
                      ? t('Ajouter des photos')
                      : t('Ajouter une photo')}
              </button>
            ) : null}
          </section>
        );
      })}
      {fiche ? <Entreprise /> : null}
      {erreur ? <p className="erreur" role="alert">{erreur}</p> : null}
      {modifiable ? (
        <div className="pile">
          {!complet ? (
            <p className="secondaire petit">{nature ? t('Il manque une pièce obligatoire.') : t('Indiquez la nature de votre pièce d’identité.')}</p>
          ) : null}
          <button className="bouton plein" style={{ justifySelf: 'start' }} disabled={!complet || enCours !== null} onClick={soumettre}>
            {statut === 'refusee' ? t('Renvoyer le dossier') : t('Envoyer à l’équipe')}
          </button>
        </div>
      ) : null}
    </div>
  );
}

/**
 * NINEA / RCCM : le prestataire les déclare, seule l'équipe les lit (il voit qu'ils sont
 * déclarés et vérifiés, jamais les numéros). Vérifiés, ils ouvrent l'acompte en ligne.
 */
function Entreprise() {
  const o = useOutils();
  const { t } = o;
  const supabase = supabaseNavigateur();
  const [etat, setEtat] = useState<{ ninea_declare: boolean; rccm_declare: boolean; verifie: boolean } | null>(null);
  const [ninea, setNinea] = useState('');
  const [rccm, setRccm] = useState('');
  const [message, setMessage] = useState<{ texte: string; erreur: boolean } | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const lire = useCallback(async () => {
    const { data } = await supabase.rpc('mon_entreprise');
    setEtat((data as typeof etat) ?? null);
  }, [supabase]);
  useEffect(() => {
    lire();
  }, [lire]);

  async function enregistrer() {
    setEnvoi(true);
    setMessage(null);
    const { error } = await supabase.rpc('declarer_entreprise', { ninea: ninea.trim(), rccm: rccm.trim() });
    setEnvoi(false);
    if (error) {
      const texte =
        error.hint === 'ninea_invalide'
          ? t('NINEA invalide : 7 à 9 chiffres, éventuellement suivis du code à 3 caractères.')
          : error.hint === 'rccm_invalide'
            ? t('RCCM invalide : par exemple SN-DKR-2020-A-12345.')
            : t('Enregistrement impossible. Réessayez.');
      return setMessage({ texte, erreur: true });
    }
    setNinea('');
    setRccm('');
    setMessage({ texte: t('Enregistré. L’équipe vérifiera ce numéro.'), erreur: false });
    lire();
  }

  const declare = etat && (etat.ninea_declare || etat.rccm_declare);
  return (
    <section className="carte pile">
      <h3>{t('NINEA ou RCCM')}{t(' · facultatif')}</h3>
      <p className="tertiaire">
        {t('Aucun acompte ne passe encore par la plateforme : le client vous règle directement. Un NINEA ou un RCCM vérifié sera demandé le jour où les acomptes y passeront. Ces numéros ne sont visibles que de l’équipe Presta Konnect.')}
      </p>
      {declare ? (
        <p className="secondaire">
          {[etat.ninea_declare ? 'NINEA' : null, etat.rccm_declare ? 'RCCM' : null].filter(Boolean).join(' · ')}
          {' — '}
          {etat.verifie ? t('vérifié par l’équipe') : t('en attente de vérification')}
        </p>
      ) : null}
      <label className="champ">
        NINEA
        <input className="saisie" value={ninea} onChange={(e) => setNinea(e.target.value)} placeholder="005123456 2G3" autoComplete="off" maxLength={13} />
      </label>
      <label className="champ">
        RCCM
        <input className="saisie" value={rccm} onChange={(e) => setRccm(e.target.value)} placeholder="SN-DKR-2020-A-12345" autoComplete="off" maxLength={40} />
      </label>
      {declare ? <p className="tertiaire petit">{t('Saisir de nouveaux numéros remplace les précédents, qui seront à revérifier.')}</p> : null}
      {message ? <p className={message.erreur ? 'erreur' : 'secondaire'} role={message.erreur ? 'alert' : 'status'}>{message.texte}</p> : null}
      <button className="bouton vide petit" style={{ justifySelf: 'start' }} disabled={envoi || (!ninea.trim() && !rccm.trim())} onClick={enregistrer}>
        {envoi ? t('Envoi…') : t('Enregistrer')}
      </button>
    </section>
  );
}

export default function Page() {
  return <Connecte>{(moi) => <Dossier key={moi.id} moi={moi} />}</Connecte>;
}
