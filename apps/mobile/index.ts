import { registerRootComponent } from 'expo';

import App from './App';
import { installerRemonteeErreurs } from './src/lib/remontee';
import { installerFinDeconnexion } from './src/lib/deconnexion';

// Erreurs non rattrapées remontées à la supervision (ANO-014).
installerRemonteeErreurs();
// Déconnexion faite sans réseau : finie dès qu'il revient (ANO-033).
installerFinDeconnexion();

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
