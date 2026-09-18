import Constants from 'expo-constants';

/**
 * Lecture centralisée de la configuration.
 * Les valeurs viennent de app.json > expo.extra (injectées au build).
 * Aucun secret en dur dans le code : l'anon key Supabase est publique par
 * conception (protégée par les policies Row Level Security côté base),
 * mais toute autre clé sensible doit passer par une Edge Function, jamais
 * par le client.
 */
const extra = Constants.expoConfig?.extra ?? {};

function required(name: string, value: unknown): string {
  if (typeof value !== 'string' || value.length === 0 || value.startsWith('SUPABASE_')) {
    throw new Error(
      `Config manquante: ${name}. Renseigne-la dans app.json > expo.extra.`,
    );
  }
  return value;
}

export const env = {
  supabaseUrl: required('supabaseUrl', extra.supabaseUrl),
  supabaseAnonKey: required('supabaseAnonKey', extra.supabaseAnonKey),
};
