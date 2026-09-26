'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { sessionChangee } from '@/lib/supabase/client';
import { supprimerMonCompte } from '@/app/actions/compte';

/**
 * Suppression du compte : confirmation, puis la fonction serveur décide —
 * effacement complet, ou anonymisation quand des réservations passées lient
 * le compte à d'autres personnes. Une réservation en cours bloque.
 */
export function SuppressionCompte({ textes }: { textes: Record<'bouton' | 'confirmation' | 'enCours' | 'erreur', string> }) {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  async function supprimer() {
    if (!confirm(textes.confirmation)) return;
    setEnvoi(true);
    setMessage(null);
    const resultat = await supprimerMonCompte();
    setEnvoi(false);
    if (resultat === 'reservations_en_cours') return setMessage(textes.enCours);
    if (resultat !== 'ok') return setMessage(textes.erreur);
    await sessionChangee();
    router.replace('/');
    router.refresh();
  }

  return (
    <div className="pile">
      <button className="bouton vide" style={{ color: 'var(--erreur)', borderColor: 'rgba(224,138,138,0.5)', justifySelf: 'start' }} disabled={envoi} onClick={supprimer}>
        {textes.bouton}
      </button>
      {message ? <p className="erreur" role="alert">{message}</p> : null}
    </div>
  );
}
