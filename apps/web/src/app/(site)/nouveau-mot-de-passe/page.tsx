'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motDePasse } from '@presta/schemas';
import { sessionChangee } from '@/lib/supabase/client';
import { changerMotDePasse, envoyerCodeMotDePasse } from '@/app/actions/compte';
import { useT } from '@/components/Langue';

export default function NouveauMotDePasse() {
  const t = useT();
  const router = useRouter();
  const [valeur, setValeur] = useState('');
  // Code reçu par e-mail : le serveur le demande quand la session a plus de
  // 24 h. Venu d'un lien « mot de passe oublié », on n'en a pas besoin.
  const [code, setCode] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  async function envoyerCode() {
    const resultat = await envoyerCodeMotDePasse();
    if (resultat === 'ok') {
      setInfo(t('Pour confirmer que c’est bien vous, nous venons d’envoyer un code à l’adresse de votre compte.'));
      return true;
    }
    setErreur(resultat === 'patienter' ? t('Patientez un instant avant de demander un nouveau code.') : t('Impossible d’envoyer le code. Réessayez.'));
    return false;
  }

  async function enregistrer(e: React.FormEvent) {
    e.preventDefault();
    const saisie = motDePasse.safeParse(valeur);
    if (!saisie.success) return setErreur(t(saisie.error.issues[0].message));
    if (code !== null && !/^\d{6,10}$/.test(code.replace(/\s/g, ''))) return setErreur(t('Saisissez le code à 6 chiffres reçu par e-mail.'));
    setEnvoi(true);
    setErreur(null);
    const resultat = await changerMotDePasse(valeur, code ?? undefined);
    if (resultat === 'code_requis') {
      if (await envoyerCode()) setCode('');
      return setEnvoi(false);
    }
    setEnvoi(false);
    if (resultat !== 'ok') {
      return setErreur(
        resultat === 'identique'
          ? t('Choisissez un mot de passe différent de l’ancien.')
          : resultat === 'invalide'
            ? t('8 caractères, une majuscule, un chiffre')
            : resultat === 'code_invalide'
              ? t('Code incorrect ou expiré.')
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
        {code !== null ? (
          <>
            {info ? (
              <p className="secondaire" role="status">
                {info}
              </p>
            ) : null}
            <label className="champ">
              {t('Code reçu par e-mail')}
              <input
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={10}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="123456"
                autoFocus
              />
            </label>
            <button
              type="button"
              className="bouton discret petit"
              onClick={() => {
                setErreur(null);
                void envoyerCode();
              }}
            >
              {t('Renvoyer le code')}
            </button>
          </>
        ) : null}
        {erreur ? <p className="erreur">{erreur}</p> : null}
        <button className="bouton plein large" disabled={envoi}>
          {code !== null ? t('Confirmer') : t('Enregistrer')}
        </button>
      </form>
    </div>
  );
}
