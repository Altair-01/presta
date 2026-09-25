'use client';
import { useState } from 'react';
import Link from 'next/link';
import { supabaseNavigateur } from '@/lib/supabase/client';
import { useT } from '@/components/Langue';

export default function MotDePasseOublie() {
  const t = useT();
  const [adresse, setAdresse] = useState('');
  const [envoye, setEnvoye] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  async function envoyer(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(adresse.trim())) return setErreur(t('Adresse e-mail invalide'));
    setEnvoi(true);
    setErreur(null);
    const { error } = await supabaseNavigateur().auth.resetPasswordForEmail(adresse.trim(), {
      redirectTo: `${location.origin}/auth/callback?suite=/nouveau-mot-de-passe`,
    });
    setEnvoi(false);
    if (error) return setErreur(t('Envoi impossible pour le moment. Réessayez dans un instant.'));
    setEnvoye(true);
  }

  return (
    <div className="page etroite" style={{ maxWidth: 480 }}>
      <form className="carte pile large" onSubmit={envoyer}>
        <h1 style={{ fontSize: 30 }}>{t('Mot de passe oublié')}</h1>
        {envoye ? (
          <>
            <p>
              {t('Si un compte existe pour {adresse}, un lien de réinitialisation vient d’y être envoyé. Il expire dans 30 minutes.', {
                adresse: adresse.trim(),
              })}
            </p>
            <p className="secondaire">{t('Pensez à regarder les indésirables.')}</p>
          </>
        ) : (
          <>
            <p className="secondaire">{t('Nous envoyons un lien de réinitialisation à votre adresse e-mail.')}</p>
            <label className="champ">
              {t('Adresse e-mail')}
              <input type="email" value={adresse} onChange={(e) => setAdresse(e.target.value)} autoComplete="email" />
            </label>
            {erreur ? <p className="erreur">{erreur}</p> : null}
            <button className="bouton plein large" disabled={envoi}>
              {t('Envoyer le lien')}
            </button>
          </>
        )}
        <Link className="lien" href="/connexion">
          {t('Retour à la connexion')}
        </Link>
      </form>
    </div>
  );
}
