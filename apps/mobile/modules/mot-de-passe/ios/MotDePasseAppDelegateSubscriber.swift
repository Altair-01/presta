import ExpoModulesCore
import ObjectiveC
import UIKit

/**
 Mot de passe affiché puis masqué : la saisie ne doit pas se perdre (retour des
 testeurs et audit UX du 05/10/2026).

 iOS vide un champ masqué à la première frappe qui suit son masquage : la
 lettre tapée remplace tout le mot de passe, et React Native ne corrige pas ce
 comportement. Quand un champ de React Native (RCTUITextField) repasse en
 masqué pendant la saisie, on efface puis on réinsère son texte comme s'il
 venait d'être tapé : la frappe suivante s'ajoute au lieu de tout remplacer.
 Un champ sans le focus n'est pas touché ; ailleurs, rien ne change.
 */
public class MotDePasseAppDelegateSubscriber: ExpoAppDelegateSubscriber {
  public func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    MotDePasseAppDelegateSubscriber.installer()
    return true
  }

  private static var installe = false

  static func installer() {
    guard !installe, let classe = NSClassFromString("RCTUITextField") else { return }
    let selecteur = NSSelectorFromString("setSecureTextEntry:")
    guard let methode = class_getInstanceMethod(classe, selecteur) else { return }
    installe = true

    typealias Setter = @convention(c) (AnyObject, Selector, Bool) -> Void
    let original = unsafeBitCast(method_getImplementation(methode), to: Setter.self)
    let remplacant: @convention(block) (UITextField, Bool) -> Void = { champ, masque in
      let avant = champ.isSecureTextEntry
      original(champ, selecteur, masque)
      guard masque, !avant, champ.isFirstResponder, let texte = champ.text, !texte.isEmpty else { return }
      champ.deleteBackward()
      if let plage = champ.textRange(from: champ.beginningOfDocument, to: champ.endOfDocument) {
        champ.replace(plage, withText: texte)
      }
    }
    let implementation = imp_implementationWithBlock(remplacant)
    // RCTUITextField surcharge le réglage ; sinon, on ajoute la surcharge à la
    // sous-classe plutôt que de modifier UITextField pour toute l'appli.
    if methode == class_getInstanceMethod(UITextField.self, selecteur) {
      class_addMethod(classe, selecteur, implementation, method_getTypeEncoding(methode))
    } else {
      method_setImplementation(methode, implementation)
    }
  }
}
