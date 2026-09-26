'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motDePasse } from '@presta/schemas';
import { supabaseNavigateur } from '@/lib/supabase/client';
import { useT } from '@/components/Langue';

export default function NouveauMotDePasse() {
  const t = useT();
  const router = useRouter();
  const [valeur, setValeur] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  async function enregistrer(e: React.FormEvent) {
    e.preventDefault();
    const saisie = motDePasse.safeParse(valeur);
    if (!saisie.success) return setErreur(t(saisie.error.issues[0].message));
    setEnvoi(true);
    const { error } = await supabaseNavigateur().auth.updateUser({ password: valeur });
    setEnvoi(false);
    if (error) {
      return setErreur(
        error.message.toLowerCase().includes('different')
          ? t('Choisissez un mot de passe différent de l’ancien.')
          : t('Le lien a peut-être expiré. Demandez-en un nouveau.'),
      );
    }
    // Mot de passe changé : les autres appareils, peut-être ceux d'un intrus, sont déconnectés.
    await supabaseNavigateur().auth.signOut({ scope: 'others' });
    router.replace('/compte');
    router.refresh();
  }

  return (
    <div className="page etroite" style={{ maxWidth: 480 }}>
      <form className="carte pile large" onSubmit={enregistrer}>
        <h1 style={{ fontSize: 30 }}>{t('Nouveau mot de passe')}</h1>
        <label className="champ">
          {t('Nouveau mot de passe')}
          <input type="password" autoComplete="new-password" value={valeur} onChange={(e) => setValeur(e.target.value)} placeholder={t('8 caractères, une majuscule, un chiffre')} />
        </label>
        {erreur ? <p className="erreur">{erreur}</p> : null}
        <button className="bouton plein large" disabled={envoi}>
          {t('Enregistrer')}
        </button>
      </form>
    </div>
  );
}
