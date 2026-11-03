'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { COOKIE_CONSENTEMENT, DUREE_CONSENTEMENT_JOURS, EVENEMENT_COOKIES, type Consentement } from '@/lib/consentement';
import { useLangue, useT } from './Langue';
import { adresseTexteJuridique } from '@presta/schemas';

/** Refus de suivi exprimé par le navigateur : Global Privacy Control, ou « Ne pas me pister ». */
function suiviRefuse(): boolean {
  const n = navigator as Navigator & { globalPrivacyControl?: boolean };
  return n.globalPrivacyControl === true || n.doNotTrack === '1';
}

function enregistrer(choix: Consentement) {
  const secure = location.protocol === 'https:' ? '; secure' : '';
  document.cookie = `${COOKIE_CONSENTEMENT}=${choix}; path=/; max-age=${DUREE_CONSENTEMENT_JOURS * 86400}; samesite=lax${secure}`;
}

/**
 * Bandeau de la première visite : accepter ou refuser la mesure d'audience, avec la même facilité
 * (deux boutons de même forme). Il ne bloque pas la page. Un navigateur qui refuse déjà le suivi
 * (GPC, Do Not Track) vaut refus : rien n'est demandé. Le lien « Gérer les cookies » le rouvre.
 * `choix` : la valeur lue par le serveur ; le bandeau s'affiche tant qu'elle manque.
 */
export function BandeauCookies({ choix }: { choix: Consentement | null }) {
  const t = useT();
  const langue = useLangue();
  const router = useRouter();
  const [ouvert, setOuvert] = useState(false);

  useEffect(() => {
    if (choix === null) {
      if (suiviRefuse()) enregistrer('refus');
      else setOuvert(true);
    }
    const rouvrir = () => setOuvert(true);
    window.addEventListener(EVENEMENT_COOKIES, rouvrir);
    return () => window.removeEventListener(EVENEMENT_COOKIES, rouvrir);
  }, [choix]);

  if (!ouvert) return null;

  const decider = (c: Consentement) => {
    enregistrer(c);
    setOuvert(false);
    // Le serveur relit le choix : la mesure se charge (ou plus) sans recharger la page.
    router.refresh();
  };

  return (
    <section className="bandeau-cookies" aria-labelledby="bandeau-cookies-titre">
      <div className="bandeau-cookies-texte">
        <h2 id="bandeau-cookies-titre">{t('Vos choix sur ce site')}</h2>
        <p>
          {t('Nous utilisons des cookies nécessaires au fonctionnement du site (session, langue). Avec votre accord, nous mesurons aussi la fréquentation et la rapidité des pages, sans publicité ni revente : cela nous aide à améliorer le service.')}{' '}
          <Link className="lien" href={adresseTexteJuridique('', 'confidentialite', langue)}>
            {t('En savoir plus')}
          </Link>
        </p>
      </div>
      <div className="bandeau-cookies-actions">
        <button type="button" className="bouton vide" onClick={() => decider('refus')}>
          {t('Refuser')}
        </button>
        <button type="button" className="bouton vide" onClick={() => decider('mesure')}>
          {t('Accepter')}
        </button>
      </div>
    </section>
  );
}

/** Lien du pied de page : rouvre le bandeau pour changer d'avis. */
export function GererCookies() {
  const t = useT();
  return (
    <button type="button" className="lien-bouton hover:text-foreground" onClick={() => window.dispatchEvent(new Event(EVENEMENT_COOKIES))}>
      {t('Gérer les cookies')}
    </button>
  );
}
