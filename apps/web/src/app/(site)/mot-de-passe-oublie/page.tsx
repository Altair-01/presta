'use client';
import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { demanderReinitialisation } from '@/app/actions/compte';
import { useT } from '@/components/Langue';
import { messageCaptcha, useCaptcha, ZoneCaptcha } from '@/components/Captcha';
import { useUtilisateur } from '@/lib/client/session';
import { destinationSure } from '@/lib/destination';

function Formulaire() {
  const t = useT();
  const parametres = useSearchParams();
  // Où revenir une fois le mot de passe changé : la page d'où l'on venait.
  const retour = destinationSure(parametres.get('retour'));
  const lienPerime = parametres.get('erreur') === 'lien';
  const moi = useUtilisateur();
  const [adresse, setAdresse] = useState('');
  const [envoye, setEnvoye] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const captcha = useCaptcha();

  async function envoyer(e: React.FormEvent) {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(adresse.trim())) return setErreur(t('Adresse e-mail invalide'));
    setEnvoi(true);
    setErreur(null);
    const jeton = await captcha.obtenirJeton();
    if (jeton === null) {
      setEnvoi(false);
      return setErreur(messageCaptcha(captcha.etat, t));
    }
    const resultat = await demanderReinitialisation(adresse.trim(), retour, jeton);
    captcha.consommer();
    setEnvoi(false);
    if (resultat === 'captcha') return setErreur(t('La vérification anti-robot n’a pas abouti. Réessayez.'));
    if (resultat !== 'ok') return setErreur(t('Envoi impossible pour le moment. Réessayez dans un instant.'));
    setEnvoye(true);
  }

  return (
    <form className="carte pile large" method="post" onSubmit={envoyer}>
      <h1 style={{ fontSize: 30 }}>{t('Mot de passe oublié')}</h1>
      {envoye ? (
        <>
          <p>
            {t('Si un compte existe pour {adresse}, un lien de réinitialisation vient d’y être envoyé. Il expire dans 30 minutes.', {
              adresse: adresse.trim(),
            })}
          </p>
          <p className="secondaire">{t('Pensez à regarder les indésirables.')}</p>
          <p className="secondaire">{t('Ouvrez le lien dans ce navigateur : c’est le seul qui peut l’utiliser.')}</p>
        </>
      ) : (
        <>
          {lienPerime ? (
            <p className="carte cadre" role="status">
              {t('Ce lien ne fonctionne plus : il a déjà servi, il a expiré, ou il a été ouvert dans un autre navigateur que celui de la demande. Demandez-en un nouveau ci-dessous.')}
            </p>
          ) : null}
          <p className="secondaire">{t('Nous envoyons un lien de réinitialisation à votre adresse e-mail.')}</p>
          <label className="champ">
            {t('Adresse e-mail')}
            <input type="email" value={adresse} onChange={(e) => setAdresse(e.target.value)} autoComplete="email" />
          </label>
          <ZoneCaptcha captcha={captcha} />
          {erreur ? <p className="erreur" role="alert">{erreur}</p> : null}
          <button className="bouton plein large" disabled={envoi}>
            {t('Envoyer le lien')}
          </button>
        </>
      )}
      {moi ? (
        <Link className="lien" href={retour}>
          {t('Retour')}
        </Link>
      ) : (
        <Link className="lien" href={`/connexion?retour=${encodeURIComponent(retour)}`}>
          {t('Retour à la connexion')}
        </Link>
      )}
    </form>
  );
}

export default function MotDePasseOublie() {
  return (
    <div className="page etroite" style={{ maxWidth: 480 }}>
      <Suspense>
        <Formulaire />
      </Suspense>
    </div>
  );
}
