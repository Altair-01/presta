'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { CLE_CAPTCHA, ORIGINE_TURNSTILE } from '@/lib/captcha';
import { useLangue, useT } from './Langue';

type Turnstile = {
  render(conteneur: HTMLElement, options: Record<string, unknown>): string;
  reset(id: string): void;
  remove(id: string): void;
};

declare global {
  interface Window {
    turnstile?: Turnstile;
  }
}

let chargement: Promise<Turnstile> | null = null;

/**
 * Script de Cloudflare, chargé une fois et seulement sur les formulaires qui
 * en ont besoin. Inséré par un script de la page, il est admis par la
 * politique de sécurité ('strict-dynamic').
 */
function chargerTurnstile(): Promise<Turnstile> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  chargement ??= new Promise<Turnstile>((ok, echec) => {
    const script = document.createElement('script');
    script.src = `${ORIGINE_TURNSTILE}/turnstile/v0/api.js?render=explicit`;
    script.async = true;
    script.onload = () => (window.turnstile ? ok(window.turnstile) : echec(new Error('turnstile')));
    script.onerror = () => echec(new Error('turnstile'));
    document.head.appendChild(script);
  }).catch((e) => {
    chargement = null;
    throw e;
  });
  return chargement;
}

type Etat = 'attente' | 'pret' | 'interaction' | 'erreur';

/**
 * Widget Turnstile, invisible tant que Cloudflare ne demande rien ; une case à
 * cocher n'apparaît qu'en cas de doute. Sans clé (lib/captcha.ts), rien n'est
 * affiché et les formulaires partent sans jeton.
 *
 * Un jeton ne sert qu'une fois et vit 5 minutes : `consommer()` en redemande
 * un après chaque envoi, réussi ou non.
 */
export function useCaptcha() {
  const langue = useLangue();
  const conteneur = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const jeton = useRef<string | null>(null);
  const enAttente = useRef<((j: string | null) => void)[]>([]);
  const [etat, setEtat] = useState<Etat>('attente');
  const [essai, setEssai] = useState(0);

  const servir = (j: string | null) => enAttente.current.splice(0).forEach((f) => f(j));

  useEffect(() => {
    if (!CLE_CAPTCHA || !conteneur.current) return;
    let annule = false;
    chargerTurnstile()
      .then((turnstile) => {
        if (annule || !conteneur.current) return;
        widget.current = turnstile.render(conteneur.current, {
          sitekey: CLE_CAPTCHA,
          appearance: 'interaction-only',
          size: 'flexible',
          language: langue,
          theme: 'dark',
          callback: (j: string) => {
            jeton.current = j;
            setEtat('pret');
            servir(j);
          },
          'before-interactive-callback': () => setEtat('interaction'),
          'expired-callback': () => {
            jeton.current = null;
            setEtat('attente');
          },
          'timeout-callback': () => {
            jeton.current = null;
            setEtat('attente');
          },
          'error-callback': () => {
            jeton.current = null;
            setEtat('erreur');
            servir(null);
            return true;
          },
        });
      })
      .catch(() => {
        if (annule) return;
        setEtat('erreur');
        servir(null);
      });
    return () => {
      annule = true;
      if (widget.current) window.turnstile?.remove(widget.current);
      widget.current = null;
      jeton.current = null;
    };
  }, [langue, essai]);

  /**
   * Le jeton à joindre à l'appel : tout de suite s'il est prêt, sinon dès que
   * Cloudflare le donne (10 s au plus). `undefined` : pas de CAPTCHA ;
   * `null` : pas de jeton (vérification à terminer, ou en échec).
   */
  const obtenirJeton = useCallback(async (): Promise<string | null | undefined> => {
    if (!CLE_CAPTCHA) return undefined;
    if (jeton.current) return jeton.current;
    if (etat === 'interaction' || etat === 'erreur') return null;
    return new Promise((ok) => {
      const fin = (j: string | null) => {
        clearTimeout(minuterie);
        ok(j);
      };
      const minuterie = setTimeout(() => {
        enAttente.current = enAttente.current.filter((f) => f !== fin);
        ok(null);
      }, 10_000);
      enAttente.current.push(fin);
    });
  }, [etat]);

  const consommer = useCallback(() => {
    jeton.current = null;
    if (widget.current && window.turnstile) {
      setEtat('attente');
      window.turnstile.reset(widget.current);
    }
  }, []);

  /** Après une erreur (script bloqué, réseau) : on recharge tout. */
  const reessayer = useCallback(() => {
    setEtat('attente');
    setEssai((n) => n + 1);
  }, []);

  return { actif: !!CLE_CAPTCHA, etat, conteneur, obtenirJeton, consommer, reessayer };
}

/** Message à afficher quand le formulaire part sans jeton. */
export function messageCaptcha(etat: Etat, t: (texte: string) => string): string {
  return etat === 'interaction'
    ? t('Terminez la vérification anti-robot, puis réessayez.')
    : t('La vérification anti-robot n’a pas abouti. Réessayez.');
}

/** Emplacement du widget, et de quoi relancer la vérification en cas d'échec. */
export function ZoneCaptcha({ captcha }: { captcha: ReturnType<typeof useCaptcha> }) {
  const t = useT();
  if (!captcha.actif) return null;
  // Tant que Cloudflare ne demande rien, la zone sort du flux : pas d'espace
  // vide dans le formulaire.
  const visible = captcha.etat === 'interaction' || captcha.etat === 'erreur';
  return (
    <div className={visible ? 'captcha' : 'captcha hors-flux'}>
      <div ref={captcha.conteneur} />
      {captcha.etat === 'erreur' ? (
        <p className="erreur" role="alert">
          {t('La vérification anti-robot n’a pas abouti. Réessayez.')}{' '}
          <button type="button" className="lien-compact" onClick={captcha.reessayer}>
            {t('Réessayer')}
          </button>
        </p>
      ) : null}
    </div>
  );
}
