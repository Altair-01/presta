import { useCallback, useRef, useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { ADRESSE_CAPTCHA, CLE_CAPTCHA } from '../lib/captcha';
import { langue, t } from '../lib/langue';
import { Button } from './Button';
import { Typo } from './Typo';

type Etat = 'attente' | 'pret' | 'interaction' | 'erreur';
type Message = { type: 'jeton'; jeton: string } | { type: 'interaction' | 'expire' | 'erreur' };

/**
 * Page du widget Turnstile, ouverte sous l'adresse du site (seul domaine admis
 * par la clé de production). Elle ne fait que renvoyer le jeton à l'appli.
 */
function page(cle: string): string {
  return `<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1">
<style>html,body{margin:0;padding:0;background:transparent;overflow:hidden}</style>
<script>
function envoyer(m){window.ReactNativeWebView.postMessage(JSON.stringify(m))}
function pret(){turnstile.render('#w',{sitekey:${JSON.stringify(cle)},appearance:'interaction-only',size:'flexible',theme:'light',language:${JSON.stringify(langue())},
callback:function(j){envoyer({type:'jeton',jeton:j})},
'before-interactive-callback':function(){envoyer({type:'interaction'})},
'expired-callback':function(){envoyer({type:'expire'})},
'timeout-callback':function(){envoyer({type:'expire'})},
'error-callback':function(){envoyer({type:'erreur'});return true}})}
</script>
<script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=pret" async defer onerror="envoyer({type:'erreur'})"></script>
</head><body><div id="w"></div></body></html>`;
}

/**
 * CAPTCHA des formulaires d'identification, invisible tant que Cloudflare ne
 * demande rien. Sans clé (lib/captcha.ts), rien n'est affiché et les appels
 * partent sans jeton.
 *
 * Un jeton ne sert qu'une fois et vit 5 minutes : `consommer()` en redemande
 * un après chaque envoi, réussi ou non.
 */
export function useCaptcha() {
  const jeton = useRef<string | null>(null);
  const enAttente = useRef<((j: string | null) => void)[]>([]);
  const [etat, setEtat] = useState<Etat>('attente');
  // Change à chaque nouveau jeton demandé : la page du widget est rechargée.
  const [essai, setEssai] = useState(0);

  const servir = (j: string | null) => enAttente.current.splice(0).forEach((f) => f(j));

  const recevoir = useCallback((e: WebViewMessageEvent) => {
    let m: Message;
    try {
      m = JSON.parse(e.nativeEvent.data) as Message;
    } catch {
      return;
    }
    if (m.type === 'jeton' && typeof m.jeton === 'string') {
      jeton.current = m.jeton;
      setEtat('pret');
      servir(m.jeton);
    } else if (m.type === 'interaction') {
      setEtat('interaction');
    } else if (m.type === 'expire') {
      jeton.current = null;
      setEtat('attente');
    } else if (m.type === 'erreur') {
      jeton.current = null;
      setEtat('erreur');
      servir(null);
    }
  }, []);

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

  /** Après un envoi, ou pour relancer une vérification en échec. */
  const consommer = useCallback(() => {
    jeton.current = null;
    setEtat('attente');
    setEssai((n) => n + 1);
  }, []);

  return { actif: !!CLE_CAPTCHA, etat, essai, recevoir, obtenirJeton, consommer, reessayer: consommer };
}

/** Message à afficher quand le formulaire part sans jeton. */
export function messageCaptcha(etat: Etat): string {
  return etat === 'interaction'
    ? t('Terminez la vérification anti-robot, puis réessayez.')
    : t('La vérification anti-robot n’a pas abouti. Réessayez.');
}

/**
 * Emplacement du widget. Tant que Cloudflare ne demande rien, la vue est
 * transparente et hors du flux : elle tourne sans prendre de place.
 */
export function ZoneCaptcha({ captcha }: { captcha: ReturnType<typeof useCaptcha> }) {
  if (!captcha.actif || !CLE_CAPTCHA) return null;
  const visible = captcha.etat === 'interaction';
  // Fragment : la vue cachée, en position absolue, ne compte pas dans
  // l'espacement du formulaire.
  return (
    <>
      <View style={visible ? styles.visible : styles.cache} pointerEvents={visible ? 'auto' : 'none'}>
        <WebView
          key={captcha.essai}
          source={{ html: page(CLE_CAPTCHA), baseUrl: ADRESSE_CAPTCHA }}
          originWhitelist={['*']}
          onMessage={captcha.recevoir}
          javaScriptEnabled
          domStorageEnabled
          scrollEnabled={false}
          setSupportMultipleWindows={false}
          style={styles.vue}
          onShouldStartLoadWithRequest={(r) => {
            // Cadres du widget (about:blank, about:srcdoc, pages de Cloudflare) :
            // toujours admis. iOS consulte cette fonction pour chaque cadre, et
            // bloquer about:srcdoc empêchait Turnstile de rendre un jeton (build 13).
            if (!r.isTopFrame || r.url.startsWith('about:')) return true;
            // Liens du widget (confidentialité de Cloudflare) : dans le navigateur.
            const admis = r.url.startsWith(ADRESSE_CAPTCHA) || r.url.startsWith('https://challenges.cloudflare.com');
            if (!admis && r.navigationType === 'click') void Linking.openURL(r.url);
            return admis;
          }}
          onError={() => captcha.recevoir({ nativeEvent: { data: '{"type":"erreur"}' } } as WebViewMessageEvent)}
        />
      </View>
      {captcha.etat === 'erreur' ? (
        <View style={styles.erreur}>
          <Typo niveau="footnote" ton="erreur">
            {t('La vérification anti-robot n’a pas abouti. Réessayez.')}
          </Typo>
          <Button variante="discret" label={t('Réessayer')} onPress={captcha.reessayer} />
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  vue: { backgroundColor: 'transparent' },
  visible: { height: 70 },
  cache: { position: 'absolute', width: 300, height: 70, opacity: 0 },
  erreur: { gap: 4 },
});
