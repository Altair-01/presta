import ExpoModulesCore
import UIKit

/**
 Aucune page privée dans l'aperçu du sélecteur d'applications.

 En passant en arrière-plan, iOS photographie l'écran et garde l'image sur le disque
 (Library/SplashBoard), où l'audit du 01/10/2026 a retrouvé une conversation (ANO-026). Le voile
 posé côté JavaScript (`CacheApercu`) arrive trop tard : React redessine après la photo. Ici, le
 voile est posé de façon synchrone, dès que la scène perd la main, sur chaque fenêtre ; il est
 retiré quand elle redevient active. Fond crème de la charte, sans contenu.
 */
public class ApercuMasqueAppDelegateSubscriber: ExpoAppDelegateSubscriber {
  private static let etiquette = 0x50524553 // « PRES »

  public func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    let centre = NotificationCenter.default
    centre.addObserver(forName: UIScene.willDeactivateNotification, object: nil, queue: nil) { note in
      Self.voiler(note.object as? UIWindowScene)
    }
    centre.addObserver(forName: UIScene.didActivateNotification, object: nil, queue: nil) { note in
      Self.devoiler(note.object as? UIWindowScene)
    }
    return true
  }

  private static func voiler(_ scene: UIWindowScene?) {
    guard let scene else { return }
    for fenetre in scene.windows where fenetre.viewWithTag(etiquette) == nil {
      let voile = UIView(frame: fenetre.bounds)
      voile.tag = etiquette
      voile.autoresizingMask = [.flexibleWidth, .flexibleHeight]
      voile.backgroundColor = UIColor(red: 1.0, green: 0.980, blue: 0.961, alpha: 1) // #FFFAF5
      fenetre.addSubview(voile)
    }
  }

  private static func devoiler(_ scene: UIWindowScene?) {
    guard let scene else { return }
    for fenetre in scene.windows {
      fenetre.viewWithTag(etiquette)?.removeFromSuperview()
    }
  }
}
