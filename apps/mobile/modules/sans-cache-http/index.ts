import { requireOptionalNativeModule } from 'expo';

/**
 * Efface les images gardées par l'appli (Android : cache disque de Fresco).
 * À appeler en quittant un compte. Sans effet dans Expo Go, où le module
 * natif n'existe pas.
 */
export async function viderCacheImages(): Promise<void> {
  const module = requireOptionalNativeModule<{ viderCacheImages(): Promise<void> }>('SansCacheHttp');
  await module?.viderCacheImages().catch(() => {});
}
