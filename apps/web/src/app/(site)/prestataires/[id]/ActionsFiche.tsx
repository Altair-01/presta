'use client';
import { evenement } from '@/lib/evenements';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { supabaseNavigateur } from '@/lib/supabase/client';
import { useUtilisateur } from '@/lib/client/session';
import { useT } from '@/components/Langue';
import { useToast } from '@/components/Toasts';

/** Favori, « Écrire » et bouton de réservation : ce qui demande un compte. */
export function ActionsFiche({
  prestataireId,
  proprietaireId,
  action,
  prestationUnique,
}: {
  prestataireId: string;
  proprietaireId: string;
  action: string;
  prestationUnique: string | null;
}) {
  const t = useT();
  const toast = useToast();
  const router = useRouter();
  const moi = useUtilisateur();
  const [favori, setFavori] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [ouverture, setOuverture] = useState(false);
  const supabase = supabaseNavigateur();

  useEffect(() => {
    if (!moi) return;
    supabase
      .from('favoris')
      .select('prestataire_id')
      .eq('profil_id', moi.id)
      .eq('prestataire_id', prestataireId)
      .maybeSingle()
      .then(({ data }) => setFavori(!!data));
  }, [moi, prestataireId, supabase]);

  const connexion = `/connexion?retour=${encodeURIComponent(`/prestataires/${prestataireId}`)}`;
  if (moi && moi.id === proprietaireId) {
    return (
      <Link className="bouton vide large" href="/espace/fiche">
        {t('Ma fiche')}
      </Link>
    );
  }

  async function basculerFavori() {
    if (!moi) return router.push(connexion);
    const avant = favori;
    setFavori(!avant);
    const { error } = avant
      ? await supabase.from('favoris').delete().eq('profil_id', moi.id).eq('prestataire_id', prestataireId)
      : await supabase.from('favoris').insert({ profil_id: moi.id, prestataire_id: prestataireId });
    if (error) {
      setFavori(avant);
      toast(t('Favori non enregistré. Vérifiez votre connexion.'), 'erreur');
    } else toast(avant ? t('Retiré de vos favoris') : t('Ajouté à vos favoris'));
  }

  async function ecrire() {
    if (!moi) return router.push(connexion);
    setOuverture(true);
    const { data, error } = await supabase.rpc('ouvrir_conversation', { prestataire: prestataireId });
    setOuverture(false);
    if (error || !data) {
      setErreur(
        error?.hint === 'trop_de_conversations'
          ? t('Vous avez ouvert beaucoup de conversations aujourd’hui. Réessayez demain.')
          : error?.hint === 'bloque' || error?.hint === 'prestataire_indisponible'
            ? t('Ce prestataire n’est pas joignable.')
            : t('Conversation indisponible. Vérifiez votre connexion.'),
      );
      return;
    }
    router.push(`/messages/${data}`);
  }

  const reserver = `/prestataires/${prestataireId}/reserver${prestationUnique ? `?prestation=${prestationUnique}` : ''}`;
  return (
    <div className="pile">
      <Link className="bouton plein large" href={moi ? reserver : `/connexion?retour=${encodeURIComponent(reserver)}`} onClick={() => evenement('clic_reserver', { connecte: Boolean(moi) })}>
        {action}
      </Link>
      <div className="ligne">
        <button type="button" className="bouton vide" style={{ flex: 1 }} onClick={ecrire} disabled={ouverture}>
          {t('Écrire')}
        </button>
        <button
          type="button"
          className="bouton vide"
          onClick={basculerFavori}
          aria-pressed={favori}
          aria-label={favori ? t('Retirer des favoris') : t('Ajouter aux favoris')}
          title={favori ? t('Retirer des favoris') : t('Ajouter aux favoris')}
        >
          <span aria-hidden="true" style={{ color: favori ? 'var(--laiton)' : undefined }}>
            {favori ? '♥' : '♡'}
          </span>
        </button>
      </div>
      {erreur ? <p className="erreur" role="alert">{erreur}</p> : null}
    </div>
  );
}
