'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useOutils } from '@/components/Langue';
import { messageCaptcha, useCaptcha, ZoneCaptcha } from '@/components/Captcha';
import { ChampMotDePasse } from '@/components/ChampMotDePasse';
import { changerAdresse } from '@/app/actions/compte';
import { useToast } from '@/components/Toasts';

/**
 * L'adresse e-mail du compte, modifiable par la personne (ANO-042), avec son
 * mot de passe actuel : une session laissée ouverte ne suffit pas. Un lien
 * part vers l'ancienne adresse et un vers la nouvelle. Une demande en attente
 * est montrée.
 */
export function AdresseCompte({ email, nouvelle, confirmee }: { email: string | null; nouvelle: string | null; confirmee: boolean }) {
  const { t } = useOutils();
  const [ouvert, setOuvert] = useState(false);
  return (
    <>
      {ouvert ? (
        <FormulaireAdresse fermer={() => setOuvert(false)} />
      ) : (
        <button
          type="button"
          className="rangee"
          onClick={() => setOuvert(true)}
          aria-label={`${t('Adresse e-mail')} : ${email ?? ''}. ${t('Modifier')}`}
          style={{ width: '100%', border: 0, color: 'inherit', font: 'inherit', cursor: 'pointer', textAlign: 'left' }}
        >
          <span className="plein">{t('Adresse e-mail')}</span>
          <span className="secondaire coupe">{email}</span>
        </button>
      )}
      {nouvelle ? (
        <p className="carte cadre petit" role="status">
          {confirmee
            ? t('Lien confirmé. Ouvrez aussi celui envoyé à l’autre adresse pour terminer le changement vers {adresse}.', { adresse: nouvelle })
            : t('Changement en attente : confirmez les liens envoyés à votre adresse actuelle et à {adresse}.', { adresse: nouvelle })}
        </p>
      ) : confirmee ? (
        <p className="carte cadre petit" role="status">
          {t('Votre adresse e-mail est changée.')}
        </p>
      ) : null}
    </>
  );
}

/** Le formulaire, monté à l'ouverture : la vérification anti-robot démarre avec lui. */
function FormulaireAdresse({ fermer }: { fermer: () => void }) {
  const { t } = useOutils();
  const router = useRouter();
  const [saisie, setSaisie] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const captcha = useCaptcha();
  const toast = useToast();

  async function envoyer(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const motDePasse = String(new FormData(e.currentTarget).get('mot_de_passe') ?? '');
    setEnvoi(true);
    const jeton = await captcha.obtenirJeton();
    if (jeton === null) {
      setEnvoi(false);
      return setErreur(messageCaptcha(captcha.etat, t));
    }
    const r = await changerAdresse(saisie, motDePasse, jeton);
    captcha.consommer();
    setEnvoi(false);
    if (r !== 'ok') {
      return setErreur(
        {
          invalide: t('Adresse e-mail invalide'),
          identique: t('C’est déjà l’adresse de votre compte.'),
          mot_de_passe: t('Mot de passe incorrect.'),
          captcha: t('La vérification anti-robot n’a pas abouti. Réessayez.'),
          prise: t('Cette adresse est déjà utilisée par un autre compte.'),
          patienter: t('Trop de demandes à la suite. Réessayez dans quelques minutes.'),
          erreur: t('Demande non envoyée. Vérifiez votre connexion, puis réessayez.'),
        }[r],
      );
    }
    toast(t('Liens envoyés à vos deux adresses'));
    fermer();
    router.refresh();
  }

  return (
    <form className="carte pile" onSubmit={envoyer} noValidate>
      <label className="champ">
        {t('Nouvelle adresse e-mail')}
        <input type="email" value={saisie} maxLength={254} autoFocus autoComplete="email" onChange={(e) => setSaisie(e.target.value)} />
      </label>
      <ChampMotDePasse libelle={t('Mot de passe actuel')} name="mot_de_passe" autoComplete="current-password" />
      <p className="tertiaire petit">{t('Confirmez ensuite avec les liens envoyés à votre adresse actuelle et à la nouvelle.')}</p>
      <ZoneCaptcha captcha={captcha} />
      {erreur ? (
        <p className="erreur" role="alert">
          {erreur}
        </p>
      ) : null}
      <div className="ligne">
        <button className="bouton plein petit" disabled={envoi}>
          {t('Envoyer les liens')}
        </button>
        <button type="button" className="bouton discret petit" onClick={fermer}>
          {t('Annuler')}
        </button>
      </div>
    </form>
  );
}
