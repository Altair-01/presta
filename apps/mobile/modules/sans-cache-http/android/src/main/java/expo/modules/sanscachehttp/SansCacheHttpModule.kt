package expo.modules.sanscachehttp

import com.facebook.drawee.backends.pipeline.Fresco
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Sur Android, React Native affiche les images avec Fresco, qui les garde aussi
 * sur le disque (cache/image_cache) : photos des conversations, pièces de
 * litige, pièces d'identité du dossier de vérification. Elles y restaient après
 * la déconnexion (audit du 01/10/2026, ANO-027) ; on les efface en partant.
 */
class SansCacheHttpModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("SansCacheHttp")

    AsyncFunction("viderCacheImages") {
      if (Fresco.hasBeenInitialized()) {
        Fresco.getImagePipeline().clearCaches()
      }
    }
  }
}
