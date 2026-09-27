'use client';
import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { nouveauLitige } from '@presta/schemas';
import { supabaseNavigateur } from '@/lib/supabase/client';
import { Connecte } from '@/components/Connecte';
import { useOutils } from '@/components/Langue';
import { MOTIFS_LITIGE, libelleMotifLitige } from '@/lib/litiges';

function Formulaire() {
  const o = useOutils();
  const { t } = o;
  const router = useRouter();
  const reservation = useSearchParams().get('reservation') ?? '';
  const [motif, setMotif] = useState('');
  const [description, setDescription] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  async function ouvrir(e: React.FormEvent) {
    e.preventDefault();
    const saisie = nouveauLitige.safeParse({ reservation, motif, description });
    if (!saisie.success) return setErreur(t(saisie.error.issues[0].message));
    setEnvoi(true);
    const { data, error } = await supabaseNavigateur().rpc('ouvrir_litige', saisie.data);
    setEnvoi(false);
    if (error) {
      const connus: Record<string, string> = {
        deja_ouvert: t('Un litige est déjà ouvert sur cette réservation.'),
        delai_depasse: t('Le délai pour ouvrir un litige sur cette réservation est dépassé.'),
        reservation_non_eligible: t('Cette réservation ne peut pas faire l’objet d’un litige.'),
        introuvable: t('Réservation introuvable.'),
      };
      return setErreur(connus[error.hint ?? ''] ?? t('Envoi impossible pour le moment. Réessayez dans un instant.'));
    }
    router.replace(`/litiges/${data}`);
  }

  return (
    <div className="page etroite" style={{ maxWidth: 560 }}>
      <form className="carte pile large" onSubmit={ouvrir}>
        <h1 style={{ fontSize: 28 }}>{t('Signaler un problème')}</h1>
        <p className="secondaire">{t('L’équipe Presta Konnect examine le litige avec vous et l’autre partie. Vos échanges restent dans le litige.')}</p>
        <label className="champ">
          {t('Motif')}
          <select className="saisie" value={motif} onChange={(e) => setMotif(e.target.value)}>
            <option value="">{t('Choisir…')}</option>
            {MOTIFS_LITIGE.map((m) => (
              <option key={m} value={m}>
                {libelleMotifLitige(o, m)}
              </option>
            ))}
          </select>
        </label>
        <label className="champ">
          {t('Que s’est-il passé ?')}
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={4000} />
        </label>
        {erreur ? (
          <p className="erreur" role="alert">
            {erreur}
          </p>
        ) : null}
        <button className="bouton plein large" disabled={envoi || !reservation}>
          {t('Ouvrir le litige')}
        </button>
      </form>
    </div>
  );
}

export default function NouveauLitige() {
  return (
    <Connecte>
      {() => (
        <Suspense>
          <Formulaire />
        </Suspense>
      )}
    </Connecte>
  );
}
