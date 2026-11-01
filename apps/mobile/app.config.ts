import type { ConfigContext, ExpoConfig } from 'expo/config';
import { validerRecette } from '../../config/recette.ts';

// Base statique dans app.json ; les valeurs propres à l'environnement viennent
// du .env (non versionné), lu par Expo au démarrage.
//
// GOOGLE_SERVICES_JSON : chemin du google-services.json de Firebase, gardé hors
// du dépôt (~/Developer/presta-cles/android/) et fourni par build-android.sh.
// Sans lui, la build Android fonctionne, sans notifications push.
export default ({ config }: ConfigContext): ExpoConfig => {
  const environnement = process.env.PRESTA_ENV ?? 'production';
  if (!['production', 'recette'].includes(environnement)) throw new Error('PRESTA_ENV doit valoir production ou recette.');
  const recette = environnement === 'recette' ? validerRecette(process.env) : null;
  return ({
  ...(config as ExpoConfig),
  ...(recette ? {
    scheme: 'presta-recette',
    ios: {
      ...config.ios, bundleIdentifier: 'sn.presta.recette', buildNumber: '1',
      infoPlist: { ...config.ios?.infoPlist, CFBundleDisplayName: 'Presta Recette' },
    },
    plugins: config.plugins?.map((p) => Array.isArray(p) && p[0] === './plugins/nom-affiche'
      ? [p[0], { ...p[1], nom: 'Presta Recette' }] : p),
  } : {}),
  android: {
    ...config.android,
    ...(recette ? { package: 'sn.presta.recette', versionCode: 1 } : {}),
    ...(process.env.GOOGLE_SERVICES_JSON ? { googleServicesFile: process.env.GOOGLE_SERVICES_JSON } : {}),
  },
  extra: {
    ...config.extra,
    ...(recette ? { environnement: 'recette', eas: recette.easProjectId ? { projectId: recette.easProjectId } : undefined } : {}),
    supabaseUrl: recette?.supabaseUrl ?? process.env.SUPABASE_URL,
    supabaseAnonKey: recette?.supabaseAnonKey ?? process.env.SUPABASE_ANON_KEY,
    // Essais seulement : force une clé Turnstile (src/lib/captcha.ts), par
    // exemple celle de Cloudflare qui impose la case à cocher.
    ...(recette ? { turnstileSiteKey: process.env.TURNSTILE_SITE_KEY ?? '1x00000000000000000000BB' }
      : process.env.TURNSTILE_SITE_KEY ? { turnstileSiteKey: process.env.TURNSTILE_SITE_KEY } : {}),
  },
  });
};
