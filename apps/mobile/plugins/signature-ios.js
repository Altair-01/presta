/**
 * Réglages de signature iOS.
 *
 * Le gabarit d'Expo écrit `CODE_SIGN_IDENTITY[sdk=iphoneos*] = "iPhone
 * Developer"` en dur, pour toutes les configurations. Cette forme
 * conditionnelle l'emporte sur une valeur passée en ligne de commande : tant
 * qu'elle est là, Xcode cherche un profil de *développement* et l'archive
 * échoue, puisqu'un envoi sur TestFlight demande un certificat de
 * distribution.
 *
 * On la remplace donc, et on inscrit l'équipe et le profil dans le projet.
 * Comme `ios/` est régénéré à chaque prebuild, c'est le seul endroit où ces
 * réglages peuvent survivre.
 *
 * La signature reste manuelle : la signature automatique de Xcode réclame un
 * appareil déclaré dans l'équipe, ce qui n'a aucun rapport avec un envoi sur
 * TestFlight. Le certificat et le profil sont créés par
 * `scripts/apple-signature.mjs`.
 */
const { withXcodeProject } = require('expo/config-plugins');

const EQUIPE = process.env.PRESTA_APPLE_TEAM || '8752P326JS';
const PROFIL = process.env.PRESTA_IOS_PROFILE || 'Presta Konnect App Store';

module.exports = function signatureIos(config) {
  const identifiant = config.ios?.bundleIdentifier || 'sn.presta.app';
  const recetteSansProfil = config.extra?.environnement === 'recette' && !process.env.PRESTA_IOS_PROFILE;
  return withXcodeProject(config, (c) => {
    const projet = c.modResults;
    const configurations = projet.pbxXCBuildConfigurationSection();

    for (const cle of Object.keys(configurations)) {
      const entree = configurations[cle];
      const reglages = entree && entree.buildSettings;
      // On ne touche qu'à la cible applicative, repérée par son identifiant.
      if (!reglages || !String(reglages.PRODUCT_BUNDLE_IDENTIFIER || '').includes(identifiant)) {
        continue;
      }

      delete reglages['CODE_SIGN_IDENTITY[sdk=iphoneos*]'];
      if (recetteSansProfil) {
        // Un simulateur ne doit jamais réclamer le profil App Store de production.
        reglages.CODE_SIGN_STYLE = 'Automatic';
        delete reglages.PROVISIONING_PROFILE_SPECIFIER;
        delete reglages.CODE_SIGN_IDENTITY;
        continue;
      }
      reglages.DEVELOPMENT_TEAM = EQUIPE;
      reglages.CODE_SIGN_STYLE = 'Manual';

      if (entree.name === 'Release') {
        reglages.CODE_SIGN_IDENTITY = '"Apple Distribution"';
        reglages.PROVISIONING_PROFILE_SPECIFIER = `"${PROFIL}"`;
      } else {
        // En débogage on signe pour le simulateur : pas d'identité imposée.
        reglages.CODE_SIGN_IDENTITY = '""';
        reglages.CODE_SIGN_STYLE = 'Automatic';
        delete reglages.PROVISIONING_PROFILE_SPECIFIER;
      }
    }

    return c;
  });
};
