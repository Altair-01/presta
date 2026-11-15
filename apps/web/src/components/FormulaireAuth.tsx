'use client';
import { evenement } from '@/lib/evenements';
import { useState } from 'react';
import Link from 'next/link';
import { retenirAdresse } from '@/lib/client/adresse-oubliee';
import { useRouter, useSearchParams } from 'next/navigation';
import { connexionIdentifiant, INDICATIFS, inscription, numeroInternational, VERSION_CONDITIONS } from '@presta/schemas';
import { clientIdentification, sessionChangee } from '@/lib/supabase/client';
import { connexionParTelephone, ouvrirSession } from '@/app/actions/compte';
import { useT } from './Langue';
import { messageCaptcha, useCaptcha, ZoneCaptcha } from './Captcha';
import { ChampMotDePasse } from './ChampMotDePasse';
import { destinationSure } from '@/lib/destination';

type Erreurs = Partial<Record<'nom_complet' | 'telephone' | 'email' | 'identifiant' | 'password' | 'general', string>>;

/**
 * Connexion et inscription : mêmes règles que l'application (schémas partagés,
 * rôle et nom transmis dans les métadonnées, messages neutres).
 */
export function FormulaireAuth({ mode }: { mode: 'connexion' | 'inscription' }) {
  const t = useT();
  const router = useRouter();
  const parametres = useSearchParams();
  const retour = destinationSure(parametres.get('retour'));
  const [role, setRole] = useState<'client' | 'prestataire'>(parametres.get('profil') === 'prestataire' ? 'prestataire' : 'client');
  const [erreurs, setErreurs] = useState<Erreurs>({});
  const [info, setInfo] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const estInscription = mode === 'inscription';
  const captcha = useCaptcha();
  // Pourquoi on arrive ici : session fermée par le site (inactivité, durée
  // maximale), ou lien d'e-mail qui n'a pas pu ouvrir de session.
  const raison = parametres.get('raison');
  const sessionFermee =
    raison === 'inactivite'
      ? t('Session fermée après une période d’inactivité. Reconnectez-vous pour reprendre là où vous en étiez.')
      : raison === 'duree'
        ? t('Votre session a atteint sa durée maximale. Reconnectez-vous pour continuer.')
        : raison === 'confirmee'
          ? t('Votre adresse est confirmée. Connectez-vous pour continuer.')
          : raison === 'lien'
            ? t('Ce lien ne fonctionne plus : il a déjà servi ou il a expiré. Connectez-vous ; si votre adresse n’est pas encore confirmée, inscrivez-vous de nouveau pour recevoir un autre lien.')
            : null;

  async function soumettre(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const valeurs = {
      email: String(f.get('email') ?? '').trim(),
      password: String(f.get('password') ?? ''),
      ...(estInscription
        ? {
            nom_complet: String(f.get('nom_complet') ?? '').trim(),
            // Indicatif choisi + numéro saisi ; une saisie illisible part telle quelle et le schéma la refuse.
            telephone:
              numeroInternational(String(f.get('indicatif') ?? '+221'), String(f.get('telephone') ?? '')) ??
              String(f.get('telephone') ?? ''),
            role,
          }
        : {}),
    };
    // Connexion : un seul champ, e-mail ou numéro de portable.
    const saisie = estInscription
      ? inscription.safeParse(valeurs)
      : connexionIdentifiant.safeParse({ identifiant: valeurs.email, password: valeurs.password });
    if (!saisie.success) {
      const parChamp: Erreurs = {};
      for (const p of saisie.error.issues) parChamp[p.path[0] as keyof Erreurs] ??= t(p.message);
      setErreurs(parChamp);
      return;
    }
    setErreurs({});
    setInfo(null);
    setEnvoi(true);
    const captchaToken = await captcha.obtenirJeton();
    if (captchaToken === null) {
      setEnvoi(false);
      return setErreurs({ general: messageCaptcha(captcha.etat, t) });
    }
    // Appel depuis le navigateur, puis la session est remise au serveur, qui
    // la range en cookies HttpOnly : elle ne reste pas ici.
    const supabase = clientIdentification();

    if (!estInscription && 'mode' in saisie.data && saisie.data.mode === 'telephone') {
      // Numéro : le serveur retrouve le compte et range la session en cookies.
      const r = await connexionParTelephone(saisie.data.telephone, saisie.data.password, captchaToken);
      captcha.consommer();
      if (r !== 'ok') {
        setEnvoi(false);
        return setErreurs({
          general:
            r === 'captcha'
              ? t('La vérification anti-robot n’a pas abouti. Réessayez.')
              : r === 'patienter'
                ? t('Trop de tentatives. Patientez quelques minutes avant de réessayer.')
                : r === 'erreur'
                  ? t('Connexion impossible pour le moment. Vérifiez votre connexion, puis réessayez.')
                  : t('Numéro ou mot de passe incorrect.'),
        });
      }
      await sessionChangee();
      setEnvoi(false);
      router.replace(retour);
      router.refresh();
      return;
    }

    if (!estInscription) {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: valeurs.email,
        password: valeurs.password,
        options: { captchaToken },
      });
      captcha.consommer();
      if (error?.code === 'captcha_failed') {
        setEnvoi(false);
        return setErreurs({ general: t('La vérification anti-robot n’a pas abouti. Réessayez.') });
      }
      if (error || !data.session || !(await ouvrirSession(data.session.access_token, data.session.refresh_token))) {
        setEnvoi(false);
        return setErreurs({ general: t('E-mail ou mot de passe incorrect.') });
      }
      await sessionChangee();
      setEnvoi(false);
      router.replace(retour);
      router.refresh();
      return;
    }

    const { data, error } = await supabase.auth.signUp({
      email: valeurs.email,
      password: valeurs.password,
      options: {
        // Créer son compte vaut acceptation de cette version des conditions.
        data: {
          role,
          nom_complet: valeurs.nom_complet,
          // Portable, au format international (gardé en privé, profils_contact).
          telephone: 'telephone' in saisie.data ? saisie.data.telephone : undefined,
          conditions: VERSION_CONDITIONS,
        },
        emailRedirectTo: `${location.origin}/auth/callback?suite=${encodeURIComponent(retour)}`,
        captchaToken,
      },
    });
    captcha.consommer();
    setEnvoi(false);
    if (error?.code === 'captcha_failed') {
      return setErreurs({ general: t('La vérification anti-robot n’a pas abouti. Réessayez.') });
    }
    if (error) {
      // Neutre : ne pas confirmer qu'une adresse a déjà un compte.
      return setErreurs({
        general: t('Inscription impossible pour le moment. Vérifiez votre adresse, ou connectez-vous si vous avez déjà un compte.'),
      });
    }
    evenement(role === 'prestataire' ? 'inscription_prestataire' : 'inscription');
    if (data.session && (await ouvrirSession(data.session.access_token, data.session.refresh_token))) {
      await sessionChangee();
      router.replace(role === 'prestataire' ? '/espace/fiche' : retour);
      router.refresh();
      return;
    }
    setInfo(t('Compte créé. Confirmez votre adresse depuis l’e-mail reçu, puis connectez-vous.'));
  }

  return (
    <form className="carte pile large" method="post" onSubmit={soumettre} noValidate>
      <div className="pile">
        <h1 style={{ fontSize: 30 }}>{estInscription ? t('Créer un compte') : t('Se connecter')}</h1>
        <p className="secondaire">{t('Les meilleurs prestataires du Sénégal, au bon moment.')}</p>
      </div>
      {sessionFermee && !estInscription ? (
        <p className="carte cadre" role="status">
          {sessionFermee}
        </p>
      ) : null}

      {estInscription ? (
        <>
          <div className="puces" role="radiogroup" aria-label={t('Type de compte')}>
            {(['client', 'prestataire'] as const).map((r) => (
              <button
                key={r}
                type="button"
                className="puce"
                role="radio"
                aria-checked={role === r}
                onClick={() => setRole(r)}
              >
                {r === 'client' ? t('Je réserve') : t('Je suis prestataire')}
              </button>
            ))}
          </div>
          <label className="champ">
            {t('Nom complet')}
            <input
              name="nom_complet"
              autoComplete="name"
              placeholder={t('Aïssatou Diop')}
              aria-invalid={!!erreurs.nom_complet}
              aria-describedby={erreurs.nom_complet ? 'erreur-nom' : undefined}
            />
            {erreurs.nom_complet ? <span className="erreur" id="erreur-nom" role="alert">{erreurs.nom_complet}</span> : null}
          </label>
          <div className="champ">
            <span id="libelle-telephone">{t('Téléphone portable')}</span>
            <div className="ligne" style={{ gap: 8, flexWrap: 'nowrap' }}>
              <select
                name="indicatif"
                defaultValue="+221"
                aria-label={t('Indicatif')}
                autoComplete="tel-country-code"
                style={{ flex: '0 1 auto', width: 'auto', maxWidth: '42%' }}
              >
                {INDICATIFS.map((i) => (
                  <option key={i.code} value={i.code}>
                    {i.code} {t(i.pays)}
                  </option>
                ))}
              </select>
              <input
                name="telephone"
                type="tel"
                inputMode="tel"
                autoComplete="tel-national"
                placeholder="77 123 45 67"
                style={{ flex: '1 1 auto', minWidth: 0 }}
                aria-labelledby="libelle-telephone"
                aria-invalid={!!erreurs.telephone}
                aria-describedby={erreurs.telephone ? 'erreur-telephone' : 'aide-telephone'}
              />
            </div>
            {erreurs.telephone ? (
              <span className="erreur" id="erreur-telephone" role="alert">{erreurs.telephone}</span>
            ) : (
              <span className="tertiaire petit" id="aide-telephone">
                {t('Jamais affiché aux autres utilisateurs. Il vous permet aussi de vous connecter.')}
              </span>
            )}
          </div>
        </>
      ) : null}

      <label className="champ">
        {estInscription ? t('E-mail') : t('E-mail ou téléphone')}
        <input
          name="email"
          type={estInscription ? 'email' : 'text'}
          autoComplete={estInscription ? 'email' : 'username'}
          autoCapitalize="none"
          spellCheck={false}
          placeholder={estInscription ? t('vous@exemple.sn') : t('vous@exemple.sn ou 77 123 45 67')}
          aria-invalid={!!(erreurs.email ?? erreurs.identifiant)}
          aria-describedby={erreurs.email ?? erreurs.identifiant ? 'erreur-email' : undefined}
        />
        {erreurs.email ?? erreurs.identifiant ? (
          <span className="erreur" id="erreur-email" role="alert">{erreurs.email ?? erreurs.identifiant}</span>
        ) : null}
      </label>
      <ChampMotDePasse
        libelle={t('Mot de passe')}
        name="password"
        autoComplete={estInscription ? 'new-password' : 'current-password'}
        // La règle reste visible pendant la saisie, au lieu de disparaître avec le texte d'exemple.
        placeholder={estInscription ? undefined : t('Votre mot de passe')}
        aide={estInscription ? t('8 caractères, une majuscule, un chiffre') : undefined}
        erreur={erreurs.password}
      />

      <ZoneCaptcha captcha={captcha} />
      {erreurs.general ? <p className="erreur" role="alert">{erreurs.general}</p> : null}
      {info ? <p className="succes">{info}</p> : null}

      {estInscription ? (
        <p className="petit secondaire">
          {t('En créant un compte, vous acceptez les')}{' '}
          <Link className="lien" href="/conditions" target="_blank">
            {t('conditions d’utilisation')}
          </Link>{' '}
          {t('et la')}{' '}
          <Link className="lien" href="/confidentialite" target="_blank">
            {t('politique de confidentialité')}
          </Link>
          .
        </p>
      ) : null}
      <button className="bouton plein large" type="submit" disabled={envoi}>
        {estInscription ? t('Créer mon compte') : t('Se connecter')}
      </button>
      <div className="ligne entre">
        {estInscription ? (
          <Link className="lien" href={`/connexion?retour=${encodeURIComponent(retour)}`}>
            {t('Déjà un compte ? Se connecter')}
          </Link>
        ) : (
          <>
            <Link className="lien" href={`/inscription?retour=${encodeURIComponent(retour)}`}>
              {t('Pas encore de compte ? S’inscrire')}
            </Link>
            <Link
              className="lien"
              href={`/mot-de-passe-oublie?retour=${encodeURIComponent(retour)}`}
              onClick={(e) => {
                const champ = e.currentTarget.closest('form')?.elements.namedItem('email');
                if (champ instanceof HTMLInputElement) retenirAdresse(champ.value);
              }}
            >
              {t('Mot de passe oublié')}
            </Link>
          </>
        )}
      </div>
    </form>
  );
}
