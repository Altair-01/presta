import ExpoModulesCore

/**
 Aucune réponse réseau conservée sur le disque.

 React Native passe par le cache d'URL partagé d'iOS, qui garde sur le disque
 (Library/Caches/<bundle>/Cache.db) les requêtes et leurs réponses — y compris
 la connexion : adresse, mot de passe et jetons en clair, puis le profil, les
 réservations, les notifications (audit du 01/10/2026, ANO-023). L'appli ne
 tire rien de ce cache : ses réponses ne sont pas réutilisables. On le remplace
 donc, avant la première requête, par un cache de capacité nulle, et on efface
 celui qu'ont laissé les versions précédentes.
 */
public class SansCacheHttpAppDelegateSubscriber: ExpoAppDelegateSubscriber {
  public func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    URLCache.shared = URLCache(memoryCapacity: 0, diskCapacity: 0, directory: nil)
    effacerAncienCache()
    return true
  }

  private func effacerAncienCache() {
    guard
      let caches = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first,
      let identifiant = Bundle.main.bundleIdentifier
    else { return }
    let dossier = caches.appendingPathComponent(identifiant, isDirectory: true)
    for nom in ["Cache.db", "Cache.db-wal", "Cache.db-shm", "fsCachedData"] {
      try? FileManager.default.removeItem(at: dossier.appendingPathComponent(nom))
    }
  }
}
