'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useT } from '@/components/Langue';
import { sessionChangee } from '@/lib/supabase/client';
import { preparerFacteur, validerFacteur, type NouveauFacteur } from '@/app/actions/second-facteur';

/**
 * Avant l'administration, le second facteur (ANO-010) : à configurer une
 * fois (QR code dans une application d'authentification), puis un code à
 * chaque nouvelle session. Sans lui, la base refuse toute permission
 * d'équipe : cet écran n'est que le chemin pour l'obtenir.
 */
export function SecondFacteur({ etat }: { etat: 'a_configurer' | 'a_verifier' }) {
  const t = useT();
  const router = useRouter();
  const [nouveau, setNouveau] = useState<NouveauFacteur | null>(null);
  const [code, setCode] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  async function configurer() {
    setErreur(null);
    setEnvoi(true);
    const f = await preparerFacteur();
    setEnvoi(false);
    if (!f) return setErreur(t('Impossible de préparer le second facteur pour le moment. Réessayez.'));
    setNouveau(f);
  }

  async function valider(e: React.FormEvent) {
    e.preventDefault();
    setErreur(null);
    setEnvoi(true);
    const r = await validerFacteur(code, nouveau?.id);
    if (r !== 'ok') {
      setEnvoi(false);
      return setErreur(
        r === 'code' ? t('Code incorrect ou expiré. Saisissez le code affiché maintenant par l’application.') : t('Vérification impossible pour le moment. Réessayez.'),
      );
    }
    await sessionChangee();
    router.refresh();
  }

  const aSaisir = etat === 'a_verifier' || nouveau;
  return (
    <main className="page etroite" style={{ maxWidth: 520 }}>
      <div className="carte pile large">
        <h1 style={{ fontSize: 28 }}>{t('Second facteur')}</h1>
        <p className="secondaire">
          {etat === 'a_verifier'
            ? t('L’administration demande, à chaque connexion, le code de votre application d’authentification.')
            : t('L’administration exige un second facteur : un code à six chiffres donné par une application d’authentification (Google Authenticator, Microsoft Authenticator, 1Password…).')}
        </p>
        {etat === 'a_configurer' && !nouveau ? (
          <button type="button" className="bouton plein large" onClick={configurer} disabled={envoi}>
            {t('Configurer le second facteur')}
          </button>
        ) : null}
        {nouveau ? (
          <div className="pile">
            <p>{t('1. Scannez ce QR code avec votre application d’authentification.')}</p>
            {/* eslint-disable-next-line @next/next/no-img-element -- image data: fournie par Supabase */}
            <img src={nouveau.qr} alt={t('QR code du second facteur')} width={200} height={200} style={{ background: '#fff', borderRadius: 12, padding: 8 }} />
            <p className="petit secondaire">
              {t('Sans appareil photo, saisissez cette clé dans l’application :')}{' '}
              <code style={{ userSelect: 'all', wordBreak: 'break-all' }}>{nouveau.secret}</code>
            </p>
            <p>{t('2. Saisissez le code qu’elle affiche.')}</p>
          </div>
        ) : null}
        {aSaisir ? (
          <form className="pile" onSubmit={valider} noValidate>
            <label className="champ">
              {t('Code à 6 chiffres')}
              <input
                name="code"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                aria-invalid={erreur ? true : undefined}
                autoFocus
              />
            </label>
            <button className="bouton plein large" type="submit" disabled={envoi || code.length !== 6}>
              {t('Vérifier le code')}
            </button>
          </form>
        ) : null}
        {erreur ? (
          <p className="erreur" role="alert">
            {erreur}
          </p>
        ) : null}
        <p className="petit tertiaire">
          {t('Téléphone perdu ou changé : demandez à un Super Admin de retirer votre facteur, puis configurez-en un nouveau.')}
        </p>
      </div>
    </main>
  );
}
