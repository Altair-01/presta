'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { nomComplet } from '@presta/schemas';
import { supabaseNavigateur } from '@/lib/supabase/client';
import { useOutils } from '@/components/Langue';
import { useToast } from '@/components/Toasts';

/**
 * Le nom affiché aux autres (conversations, avis, demandes), modifiable sur
 * place. Seul le nom se change ainsi : le rôle et le statut du compte restent
 * à l'équipe, la base y veille.
 */
export function NomCompte({ id, nom }: { id: string; nom: string | null }) {
  const { t } = useOutils();
  const router = useRouter();
  const toast = useToast();
  const [saisie, setSaisie] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  async function enregistrer(e: React.FormEvent) {
    e.preventDefault();
    const valeur = nomComplet.safeParse(saisie ?? '');
    if (!valeur.success) return setErreur(t(valeur.error.issues[0].message));
    setEnvoi(true);
    const { error } = await supabaseNavigateur().from('profils').update({ nom_complet: valeur.data }).eq('id', id);
    setEnvoi(false);
    if (error) return setErreur(t('Nom non enregistré. Vérifiez votre connexion, puis réessayez.'));
    setSaisie(null);
    setErreur(null);
    toast(t('Nom enregistré'));
    router.refresh();
  }

  if (saisie === null) {
    return (
      <button
        type="button"
        className="rangee"
        onClick={() => setSaisie(nom ?? '')}
        aria-label={`${t('Nom')} : ${nom || t('À renseigner')}. ${t('Modifier')}`}
        style={{ width: '100%', border: 0, color: 'inherit', font: 'inherit', cursor: 'pointer', textAlign: 'left' }}
      >
        <span className="plein">{t('Nom')}</span>
        <span className="secondaire">{nom || t('À renseigner')}</span>
      </button>
    );
  }
  return (
    <form className="carte pile" onSubmit={enregistrer}>
      <label className="champ">
        {t('Votre nom')}
        <input value={saisie} maxLength={120} autoFocus autoComplete="name" onChange={(e) => setSaisie(e.target.value)} />
      </label>
      <p className="tertiaire petit">{t('C’est le nom que voient les personnes avec qui vous échangez.')}</p>
      {erreur ? (
        <p className="erreur" role="alert">
          {erreur}
        </p>
      ) : null}
      <div className="ligne">
        <button className="bouton plein petit" disabled={envoi}>
          {t('Enregistrer')}
        </button>
        <button
          type="button"
          className="bouton discret petit"
          onClick={() => {
            setSaisie(null);
            setErreur(null);
          }}
        >
          {t('Annuler')}
        </button>
      </div>
    </form>
  );
}
