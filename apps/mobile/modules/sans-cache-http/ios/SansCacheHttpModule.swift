import ExpoModulesCore

/// Pendant de `viderCacheImages()` côté iOS : le cache d'URL est déjà de
/// capacité nulle, et React Native ne garde ses images qu'en mémoire. On vide
/// quand même ce qui pourrait traîner.
public class SansCacheHttpModule: Module {
  public func definition() -> ModuleDefinition {
    Name("SansCacheHttp")

    AsyncFunction("viderCacheImages") {
      URLCache.shared.removeAllCachedResponses()
    }
  }
}
