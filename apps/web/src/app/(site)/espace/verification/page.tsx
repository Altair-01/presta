'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import type { User } from '@supabase/supabase-js';
import type { PieceVerification, TypePiece, Verification } from '@presta/types';
import { supabaseNavigateur } from '@/lib/supabase/client';
import { normaliserImage } from '@/lib/client/medias';
import { Connecte } from '@/components/Connecte';
import { Vignette } from '@/components/Vignette';
import { useOutils } from '@/components/Langue';

function Dossier({ moi }: { moi: User }) {
  const o = useOutils();
  const { t } = o;
  const supabase = supabaseNavigateur();
  const [fiche, setFiche] = useState<{ id: string; verifie: boolean } | null | undefined>(undefined);
  const [verification, setVerification] = useState<Verification | null>(null);
  const [pieces, setPieces] = useState<PieceVerification[]>([]);
  const [enCours, setEnCours] = useState<TypePiece | 'envoi' | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const cible = useRef<TypePiece | null>(null);
  const fichier = useRef<HTMLInputElement>(null);

  const PIECES: { type: TypePiece; titre: string; aide: string; requise: boolean; multiple?: boolean }[] = [
    { type: 'identite_recto', titre: t('Pièce d’identité, recto'), aide: t('Carte d’identité, passeport ou permis, lisible et en entier.'), requise: true },
    { type: 'identite_verso', titre: t('Pièce d’identité, verso'), aide: t('Le dos de la même pièce.'), requise: true },
    { type: 'selfie', titre: t('Photo de vous avec la pièce'), aide: t('Votre visage et la pièce d’identité sur la même photo.'), requise: true },
    { type: 'registre', titre: t('NINEA ou registre du commerce'), aide: t('Si vous en avez un. Il rassure les clients professionnels.'), requise: false },
    { type: 'realisation', titre: t('Réalisations'), aide: t('Quelques photos de votre travail : elles aident l’équipe à valider votre métier.'), requise: false, multiple: true },
  ];

  const charger = useCallback(async () => {
    const { data: f } = await supabase.from('prestataires').select('id, verifie').eq('profil_id', moi.id).maybeSingle();
    setFiche(f ?? null);
    if (!f) return;
    const [v, p] = await Promise.all([
      supabase.from('verifications').select('*').eq('prestataire_id', f.id).maybeSingle(),
      supabase.from('pieces_verification').select('*').eq('prestataire_id', f.id).order('created_at'),
    ]);
    setVerification((v.data as Verification | null) ?? null);
    setPieces((p.data ?? []) as PieceVerification[]);
  }, [supabase, moi.id]);
  useEffect(() => {
    charger();
  }, [charger]);

  if (fiche === undefined) return <div className="page" aria-busy="true" />;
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

  const statut = verification?.statut ?? 'brouillon';
  const modifiable = statut === 'brouillon' || statut === 'refusee';
  const complet = PIECES.filter((p) => p.requise).every((p) => pieces.some((x) => x.type === p.type));
  const libelleStatut = { brouillon: t('À compléter'), soumise: t('En cours d’examen'), validee: t('Vérifiée'), refusee: t('À corriger') }[statut];
  const explication = {
    brouillon: t('Déposez les pièces ci-dessous, puis envoyez votre dossier. Tant que votre fiche n’est pas vérifiée, les clients ne la voient pas.'),
    soumise: t('Dossier envoyé le {date}. L’équipe l’examine : vous serez prévenu dès que c’est fait.', {
      date: verification?.soumise_le ? new Date(verification.soumise_le).toLocaleDateString(o.locale, { day: 'numeric', month: 'long' }) : '',
    }),
    validee: t('Votre fiche est vérifiée : les clients la voient et peuvent vous réserver.'),
    refusee: t('L’équipe vous demande une correction avant de valider votre fiche.'),
  }[statut];

  async function ajouter(f: File | undefined) {
    const type = cible.current;
    if (!f || !type || !fiche) return;
    setEnCours(type);
    setErreur(null);
    const image = await normaliserImage(f).catch(() => null);
    if (!image) {
      setEnCours(null);
      return setErreur(t('Envoi impossible.'));
    }
    const chemin = `${fiche.id}/${type}-${Date.now()}.jpg`;
    const { error: depot } = await supabase.storage.from('verifications').upload(chemin, image, { contentType: 'image/jpeg', upsert: false });
    if (depot) {
      setEnCours(null);
      return setErreur(t('Envoi impossible. Vérifiez votre connexion, puis réessayez.'));
    }
    const { error } = await supabase.from('pieces_verification').insert({ prestataire_id: fiche.id, type, chemin });
    if (error) {
      await supabase.storage.from('verifications').remove([chemin]);
      setErreur(error.hint === 'trop_de_pieces' ? t('Dossier complet : retirez une pièce avant d’en ajouter.') : t('Pièce non enregistrée. Réessayez.'));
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
    const { error } = await supabase.rpc('soumettre_verification');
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
      <div className="pile">
        <h1>{t('Vérification')}</h1>
        <p className="secondaire">{libelleStatut}</p>
      </div>
      <div className="carte">
        <p>{explication}</p>
        {statut === 'refusee' && verification?.motif_refus ? <p className="laiton">{verification.motif_refus}</p> : null}
        <p className="tertiaire">{t('Vos pièces restent privées : seule l’équipe Presta Konnect peut les consulter.')}</p>
      </div>
      <input ref={fichier} type="file" accept="image/*" capture="environment" hidden onChange={(e) => ajouter(e.target.files?.[0])} />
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
                  cible.current = p.type;
                  fichier.current?.click();
                }}
              >
                {enCours === p.type ? t('Envoi…') : t('Ajouter une photo')}
              </button>
            ) : null}
          </section>
        );
      })}
      {erreur ? <p className="erreur">{erreur}</p> : null}
      {modifiable ? (
        <div className="pile">
          {!complet ? <p className="secondaire petit">{t('Il manque une pièce obligatoire.')}</p> : null}
          <button className="bouton plein" style={{ justifySelf: 'start' }} disabled={!complet || enCours !== null} onClick={soumettre}>
            {statut === 'refusee' ? t('Renvoyer le dossier') : t('Envoyer à l’équipe')}
          </button>
        </div>
      ) : null}
    </div>
  );
}

export default function Page() {
  return <Connecte>{(moi) => <Dossier moi={moi} />}</Connecte>;
}
