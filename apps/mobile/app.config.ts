import type { ConfigContext, ExpoConfig } from 'expo/config';

// Base statique dans app.json ; les valeurs propres à l'environnement viennent
// du .env (non versionné), lu par Expo au démarrage.
export default ({ config }: ConfigContext): ExpoConfig => ({
  ...(config as ExpoConfig),
  extra: {
    ...config.extra,
    supabaseUrl: process.env.SUPABASE_URL,
    supabaseAnonKey: process.env.SUPABASE_ANON_KEY,
  },
});
