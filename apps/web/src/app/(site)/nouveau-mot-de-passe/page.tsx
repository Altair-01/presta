'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motDePasse } from '@presta/schemas';
import { sessionChangee } from '@/lib/supabase/client';
import { changerMotDePasse } from '@/app/actions/compte';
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
    const resultat = await changerMotDePasse(valeur);
    setEnvoi(false);
    if (resultat !== 'ok') {
      return setErreur(
        resultat === 'identique'
          ? t('Choisissez un mot de passe différent de l’ancien.')
          : resultat === 'invalide'
            ? t('8 caractères, une majuscule, un chiffre')
            : t('Le lien a peut-être expiré. Demandez-en un nouveau.'),
      );
    }
    // Mot de passe changé : les autres appareils, peut-être ceux d'un intrus,
    // sont déconnectés par le serveur.
    await sessionChangee();
    router.replace('/compte');
    router.refresh();
  }

  return (
    <div className="page etroite" style={{ maxWidth: 480 }}>
      <form className="carte pile large" method="post" onSubmit={enregistrer}>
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
