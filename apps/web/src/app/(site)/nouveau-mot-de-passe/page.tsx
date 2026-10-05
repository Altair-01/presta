'use client';
import { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { motDePasse } from '@presta/schemas';
import { sessionChangee } from '@/lib/supabase/client';
import { useUtilisateur } from '@/lib/client/session';
import { changerMotDePasse, envoyerCodeMotDePasse } from '@/app/actions/compte';
import { useT } from '@/components/Langue';
import { ChampMotDePasse } from '@/components/ChampMotDePasse';
import { destinationSure } from '@/lib/destination';

function Formulaire() {
  const t = useT();
  const router = useRouter();
  // Où aller ensuite : la page d'où l'on venait (Mon compte, ou celle qu'on
  // voulait ouvrir avant de se connecter), sinon l'accueil.
  const destination = destinationSure(useSearchParams().get('retour'));
  const moi = useUtilisateur();
  const [valeur, setValeur] = useState('');
  // Code reçu par e-mail : le serveur le demande quand la session a plus de
  // 24 h. Venu d'un lien « mot de passe oublié », on n'en a pas besoin.
  const [code, setCode] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [fait, setFait] = useState(false);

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
    // sont déconnectés par le serveur. On le dit avant de repartir.
    await sessionChangee();
    setFait(true);
  }

  // Sans session (lien périmé, ouvert ailleurs, ou page ouverte directement) :
  // inutile de montrer un formulaire qui échouerait.
  if (moi === undefined) return <div className="carte" aria-busy="true" style={{ minHeight: 200 }} />;
  if (moi === null && !fait) {
    return (
      <div className="carte pile large">
        <h1 style={{ fontSize: 30 }}>{t('Nouveau mot de passe')}</h1>
        <p>{t('Ce lien ne fonctionne plus : il a déjà servi, il a expiré, ou il a été ouvert dans un autre navigateur que celui de la demande.')}</p>
        <Link className="bouton plein large" href={`/mot-de-passe-oublie?retour=${encodeURIComponent(destination)}`}>
          {t('Demander un nouveau lien')}
        </Link>
      </div>
    );
  }

  if (fait) {
    return (
      <div className="carte pile large" role="status">
        <h1 style={{ fontSize: 30 }}>{t('Mot de passe modifié')}</h1>
        <p>{t('Vous êtes connecté avec votre nouveau mot de passe. Vos autres appareils ont été déconnectés.')}</p>
        <button
          type="button"
          className="bouton plein large"
          autoFocus
          onClick={() => {
            router.replace(destination);
            router.refresh();
          }}
        >
          {destination === '/' ? t('Aller à l’accueil') : destination === '/compte' ? t('Retour à mon compte') : t('Continuer')}
        </button>
      </div>
    );
  }

  return (
    <form className="carte pile large" method="post" onSubmit={enregistrer}>
      <h1 style={{ fontSize: 30 }}>{t('Nouveau mot de passe')}</h1>
      <ChampMotDePasse
        libelle={t('Nouveau mot de passe')}
        autoComplete="new-password"
        value={valeur}
        onChange={(e) => setValeur(e.target.value)}
        aide={t('8 caractères, une majuscule, un chiffre')}
      />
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
      {erreur ? <p className="erreur" role="alert">{erreur}</p> : null}
      <button className="bouton plein large" disabled={envoi}>
        {code !== null ? t('Confirmer') : t('Enregistrer')}
      </button>
    </form>
  );
}

export default function NouveauMotDePasse() {
  return (
    <div className="page etroite" style={{ maxWidth: 480 }}>
      <Suspense>
        <Formulaire />
      </Suspense>
    </div>
  );
}
