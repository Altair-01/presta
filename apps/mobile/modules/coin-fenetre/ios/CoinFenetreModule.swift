import ExpoModulesCore
import UIKit

public class CoinFenetreModule: Module {
  public func definition() -> ModuleDefinition {
    Name("CoinFenetre")

    View(CoinFenetreView.self) {
      Events("onMesure")
    }
  }
}

/// Mesure la place que prennent les commandes de fenêtre d'iPadOS 26 — les
/// trois points en haut à gauche d'une fenêtre. La marge de sécurité ordinaire
/// ne les compte pas : sans cela, elles recouvrent le bouton Retour, et le
/// toucher ouvre les commandes au lieu de revenir en arrière.
///
/// Deux mesures, celles qu'Apple propose : décaler vers la droite (`gauche`)
/// ou vers le bas (`haut`). Zéro sur iPhone et avant iOS 26.
public class CoinFenetreView: ExpoView {
  let onMesure = EventDispatcher()
  private var derniere: [String: CGFloat]?

  public required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    isUserInteractionEnabled = false
  }

  public override func layoutSubviews() {
    super.layoutSubviews()
    mesurer()
  }

  public override func safeAreaInsetsDidChange() {
    super.safeAreaInsetsDidChange()
    mesurer()
  }

  private func mesurer() {
    var marges: [String: CGFloat] = ["gauche": 0, "haut": 0]
    if #available(iOS 26.0, *) {
      let ordinaire = safeAreaInsets
      let decalee = edgeInsets(for: .safeArea(cornerAdaptation: .horizontal))
      let abaissee = edgeInsets(for: .safeArea(cornerAdaptation: .vertical))
      marges["gauche"] = max(0, decalee.left - ordinaire.left)
      marges["haut"] = max(0, abaissee.top - ordinaire.top)
    }
    guard marges != derniere else { return }
    derniere = marges
    onMesure(marges)
  }
}
