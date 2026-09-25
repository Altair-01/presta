'use client';
import { use, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { PieceVerification, TypePiece } from '@presta/types';
import { supabaseNavigateur } from '@/lib/supabase/client';
import { Connecte } from '@/components/Connecte';
import { Vignette } from '@/components/Vignette';
import { useOutils } from '@/components/Langue';

type Fiche = { nom_entreprise: string; description: string | null; quartier: string | null; ville: string | null; categories: { label: string } | null };

function Examen({ id }: { id: string }) {
  const o = useOutils();
  const { t } = o;
  const router = useRouter();
  const supabase = supabaseNavigateur();
  const [fiche, setFiche] = useState<Fiche | null | undefined>(undefined);
  const [pieces, setPieces] = useState<PieceVerification[]>([]);
  const [motif, setMotif] = useState('');
  const [decision, setDecision] = useState<'oui' | 'non' | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const titres: [TypePiece, string, boolean][] = [
    ['identite_recto', t('Pièce d’identité, recto'), true],
    ['identite_verso', t('Pièce d’identité, verso'), true],
    ['selfie', t('Photo de vous avec la pièce'), true],
    ['registre', t('NINEA ou registre du commerce'), false],
    ['realisation', t('Réalisations'), false],
  ];

  useEffect(() => {
    Promise.all([
      supabase.from('prestataires').select('nom_entreprise, description, quartier, ville, categories(label)').eq('id', id).maybeSingle(),
      supabase.from('pieces_verification').select('*').eq('prestataire_id', id).order('created_at'),
    ]).then(([f, p]) => {
      setFiche((f.data as unknown as Fiche) ?? null);
      setPieces((p.data ?? []) as PieceVerification[]);
    });
  }, [supabase, id]);

  if (fiche === undefined) return <div className="page" aria-busy="true" />;

  async function decider(valider: boolean) {
    setDecision(valider ? 'oui' : 'non');
    setErreur(null);
    const { error } = await supabase.rpc('examiner_verification', { prestataire: id, valider, motif: motif.trim() || undefined });
    setDecision(null);
    if (error) {
      return setErreur(
        error.hint === 'motif_requis'
          ? t('Expliquez au prestataire ce qu’il doit corriger.')
          : error.hint === 'rien_a_examiner'
            ? t('Ce dossier a déjà été examiné.')
            : t('Décision non enregistrée. Réessayez.'),
      );
    }
    router.push('/equipe/verifications');
  }

  return (
    <div className="page etroite">
      <div className="pile">
        <h1>{fiche?.nom_entreprise ?? t('Dossier')}</h1>
        <p className="secondaire">{[o.catalogue(fiche?.categories?.label), fiche?.quartier ?? fiche?.ville].filter(Boolean).join(' · ')}</p>
      </div>
      {fiche?.description ? <p className="carte secondaire">{fiche.description}</p> : null}
      {titres.map(([type, titre, requise]) => {
        const deposees = pieces.filter((x) => x.type === type);
        if (!deposees.length && !requise) return null;
        return (
          <section key={type} className="pile">
            <h3>{titre}</h3>
            {deposees.length ? deposees.map((x) => <Vignette key={x.id} chemin={x.chemin} grande />) : <p className="erreur">{t('Pièce manquante')}</p>}
          </section>
        );
      })}
      <label className="champ">
        {t('Motif, en cas de refus')}
        <textarea value={motif} maxLength={500} placeholder={t('Ce que le prestataire doit corriger')} onChange={(e) => setMotif(e.target.value)} />
      </label>
      {erreur ? <p className="erreur">{erreur}</p> : null}
      <div className="ligne">
        <button className="bouton plein" disabled={decision !== null} onClick={() => decider(true)}>
          {t('Valider')}
        </button>
        <button className="bouton vide" disabled={decision !== null} onClick={() => decider(false)}>
          {t('Refuser')}
        </button>
      </div>
    </div>
  );
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <Connecte>{() => <Examen id={id} />}</Connecte>;
}
