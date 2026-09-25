// Nom affiché sous l'icône Android.
//
// `name` dans app.json nomme aussi les projets natifs (Presta.xcworkspace,
// schéma Xcode, projet Gradle) : on le garde court et stable, et le nom de
// marque passe par ce greffon. Côté iOS, c'est CFBundleDisplayName dans
// app.json.
const { withStringsXml, AndroidConfig } = require('expo/config-plugins');

module.exports = function nomAffiche(config, { nom }) {
  return withStringsXml(config, (modifiee) => {
    modifiee.modResults = AndroidConfig.Strings.setStringItem(
      [{ $: { name: 'app_name', translatable: 'false' }, _: nom }],
      modifiee.modResults,
    );
    return modifiee;
  });
};
