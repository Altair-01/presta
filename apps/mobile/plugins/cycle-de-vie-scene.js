/**
 * Adoption du cycle de vie « scène » d'UIKit.
 *
 * Depuis iOS 26, une application compilée avec le SDK récent qui ne déclare pas
 * `UIApplicationSceneManifest` est arrêtée par le système dès le lancement —
 * écran noir, puis retour à l'accueil. Expo SDK 57 embarque bien le délégué de
 * scène (`EXExpoAppSceneDelegate`), mais son gabarit ne génère ni la
 * déclaration dans Info.plist, ni l'AppDelegate qui va avec.
 *
 * Ce greffon comble les deux manques. Il vivra ici jusqu'à ce qu'Expo le fasse
 * lui-même ; il se désactive alors tout seul, puisqu'il vérifie avant d'agir.
 *
 * Deux changements dans l'AppDelegate généré :
 *  - il déclare se conformer à `ExpoReactNativeFactoryProvider`, sans quoi le
 *    délégué de scène s'arrête sur une erreur fatale ;
 *  - il cesse de créer la fenêtre et de démarrer React Native, car c'est
 *    désormais le délégué de scène qui s'en charge. Faire les deux donnerait
 *    deux vues racines superposées.
 */
const { withInfoPlist, withAppDelegate } = require('expo/config-plugins');

const MANIFESTE_SCENE = {
  UIApplicationSupportsMultipleScenes: false,
  UISceneConfigurations: {
    UIWindowSceneSessionRoleApplication: [
      {
        UISceneConfigurationName: 'Default Configuration',
        UISceneDelegateClassName: 'EXExpoAppSceneDelegate',
      },
    ],
  },
};

const DECLARATION = 'class AppDelegate: ExpoAppDelegate {';
const DEMARRAGE = /#if os\(iOS\) \|\| os\(tvOS\)\r?\n\s*window = UIWindow\(frame: UIScreen\.main\.bounds\)\r?\n\s*factory\.startReactNative\([\s\S]*?\)\r?\n#endif\r?\n/;

module.exports = function cycleDeVieScene(config) {
  const avecManifeste = withInfoPlist(config, (c) => {
    if (!c.modResults.UIApplicationSceneManifest) {
      c.modResults.UIApplicationSceneManifest = MANIFESTE_SCENE;
    }
    return c;
  });

  return withAppDelegate(avecManifeste, (c) => {
    let source = c.modResults.contents;

    if (source.includes('ExpoReactNativeFactoryProvider')) {
      // Expo a fini par le générer : plus rien à faire.
      return c;
    }

    if (!source.includes(DECLARATION)) {
      throw new Error(
        "cycle-de-vie-scene : la déclaration de l'AppDelegate a changé. " +
        'Vérifier si Expo gère désormais le cycle de vie des scènes, et retirer ce greffon le cas échéant.'
      );
    }

    source = source.replace(
      DECLARATION,
      'class AppDelegate: ExpoAppDelegate, ExpoReactNativeFactoryProvider {'
    );

    if (!DEMARRAGE.test(source)) {
      throw new Error(
        "cycle-de-vie-scene : le démarrage de React Native dans l'AppDelegate n'a pas la forme attendue. " +
        'Le retirer à la main ferait doublon avec le délégué de scène.'
      );
    }

    source = source.replace(
      DEMARRAGE,
      '    // La fenêtre et le démarrage de React Native appartiennent au délégué\n' +
      '    // de scène (EXExpoAppSceneDelegate), qui les reprend ici.\n'
    );

    c.modResults.contents = source;
    return c;
  });
};
