'use client';
import { Fragment, Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { demanderReinitialisation } from '@/app/actions/compte';
import { useT } from '@/components/Langue';
import { messageCaptcha, useCaptcha, ZoneCaptcha } from '@/components/Captcha';
import { useUtilisateur } from '@/lib/client/session';
import { adresseRetenue } from '@/lib/client/adresse-oubliee';
import { destinationSure } from '@/lib/destination';

// Supabase refuse un second envoi vers la même adresse avant 60 s (`max_frequency`, par défaut) :
// un renvoi plus tôt serait accepté sans rien envoyer.
const ATTENTE = 60;

function Formulaire() {
  const t = useT();
  const parametres = useSearchParams();
  // Où revenir une fois le mot de passe changé : la page d'où l'on venait.
  const retour = destinationSure(parametres.get('retour'));
  const lienPerime = parametres.get('erreur') === 'lien';
  const moi = useUtilisateur();
  const [adresse, setAdresse] = useState('');
  const [touche, setTouche] = useState(false);
  const [envoye, setEnvoye] = useState(false);
  const [renvoye, setRenvoye] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [attente, setAttente] = useState(0);
  const captcha = useCaptcha();
  const annonce = useRef<HTMLDivElement>(null);
  const champ = useRef<HTMLInputElement>(null);

  // L'adresse tapée sur la connexion, sinon celle du compte ; jamais par-dessus une saisie.
  const courriel = moi?.email;
  useEffect(() => {
    if (touche) return;
    const reprise = adresseRetenue() || courriel;
    if (reprise) setAdresse(reprise);
  }, [courriel, touche]);

  useEffect(() => {
    if (attente <= 0) return;
    const id = setTimeout(() => setAttente((s) => s - 1), 1000);
    return () => clearTimeout(id);
  }, [attente]);

  // Le message de réussite prend le focus : un lecteur d'écran le lit aussitôt.
  useEffect(() => {
    if (envoye) annonce.current?.focus();
  }, [envoye]);

  async function demander() {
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
    setRenvoye(envoye);
    setEnvoye(true);
    setAttente(ATTENTE);
  }

  function changerAdresse() {
    setEnvoye(false);
    setRenvoye(false);
    setErreur(null);
    setTimeout(() => champ.current?.focus(), 0);
  }

  return (
    <form
      className="carte pile large"
      method="post"
      onSubmit={(e) => {
        e.preventDefault();
        void demander();
      }}
    >
      <h1 style={{ fontSize: 30 }}>{envoye ? t('Demande reçue') : t('Mot de passe oublié')}</h1>
      {/* Le texte, puis le CAPTCHA, puis les boutons. Le CAPTCHA reste monté d'un état à l'autre (son
          widget n'est dessiné qu'une fois) ; une clé par état, sinon React réemploie le bouton
          « Changer d'adresse » comme bouton d'envoi pendant le clic même, et la demande repart. */}
      {envoye ? (
        <div key="envoye" ref={annonce} tabIndex={-1} role="status" className="pile" style={{ outline: 'none' }}>
          <p>
            {t('Si un compte correspond à {adresse}, vous allez recevoir un e-mail avec les instructions pour réinitialiser votre mot de passe. Le lien expire dans 30 minutes.', {
              adresse: adresse.trim(),
            })}
          </p>
          <p className="secondaire">{t('Si vous ne recevez rien (pensez à regarder les indésirables), aucun compte ne correspond à cette adresse : créez-en un.')}</p>
          <p className="secondaire">{t('Ouvrez le lien dans ce navigateur : c’est le seul qui peut l’utiliser.')}</p>
          {renvoye ? (
            <p className="secondaire">{t('Si un compte correspond à cette adresse, un nouveau lien est parti. Seul le dernier lien reçu fonctionne.')}</p>
          ) : null}
        </div>
      ) : (
        <Fragment key="formulaire">
          {lienPerime ? (
            <p className="carte cadre" role="status">
              {t('Ce lien ne fonctionne plus : il a déjà servi, il a expiré, ou il a été ouvert dans un autre navigateur que celui de la demande. Demandez-en un nouveau ci-dessous.')}
            </p>
          ) : null}
          <p className="secondaire">{t('Nous envoyons un lien de réinitialisation à votre adresse e-mail.')}</p>
          <label className="champ">
            {t('Adresse e-mail')}
            <input
              ref={champ}
              type="email"
              value={adresse}
              onChange={(e) => {
                setTouche(true);
                setAdresse(e.target.value);
              }}
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              aria-describedby="aide-adresse"
            />
            <span className="tertiaire" id="aide-adresse">
              {t('Vous vous connectez avec votre numéro ? Indiquez l’adresse e-mail de votre compte.')}
            </span>
          </label>
        </Fragment>
      )}
      <ZoneCaptcha captcha={captcha} />
      {erreur ? <p className="erreur" role="alert">{erreur}</p> : null}
      {envoye ? (
        <Fragment key="actions-envoye">
          <button className="bouton vide large" disabled={envoi || attente > 0} aria-busy={envoi}>
            {envoi
              ? t('Envoi en cours…')
              : attente > 0
                ? t('Renvoyer dans {attente} s', { attente })
                : t('Renvoyer le lien')}
          </button>
          {moi === null ? (
            <Link className="bouton vide large" href={`/inscription?retour=${encodeURIComponent(retour)}`}>
              {t('Créer un compte')}
            </Link>
          ) : null}
          <button type="button" className="bouton discret" onClick={changerAdresse}>
            {t('Changer d’adresse')}
          </button>
        </Fragment>
      ) : (
        <button key="envoyer" className="bouton plein large" disabled={envoi} aria-busy={envoi}>
          {envoi ? t('Envoi en cours…') : t('Envoyer le lien')}
        </button>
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
