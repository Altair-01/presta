import type { ConfigContext, ExpoConfig } from 'expo/config';

// Base statique dans app.json ; les valeurs propres à l'environnement viennent
// du .env (non versionné), lu par Expo au démarrage.
//
// GOOGLE_SERVICES_JSON : chemin du google-services.json de Firebase, gardé hors
// du dépôt (~/Developer/presta-cles/android/) et fourni par build-android.sh.
// Sans lui, la build Android fonctionne, sans notifications push.
export default ({ config }: ConfigContext): ExpoConfig => ({
  ...(config as ExpoConfig),
  android: {
    ...config.android,
    ...(process.env.GOOGLE_SERVICES_JSON ? { googleServicesFile: process.env.GOOGLE_SERVICES_JSON } : {}),
  },
  extra: {
    ...config.extra,
    supabaseUrl: process.env.SUPABASE_URL,
    supabaseAnonKey: process.env.SUPABASE_ANON_KEY,
  },
});
