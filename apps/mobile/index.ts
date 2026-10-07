import { registerRootComponent } from 'expo';

import App from './App';
import { installerRemonteeErreurs } from './src/lib/remontee';

// Erreurs non rattrapées remontées à la supervision (ANO-014).
installerRemonteeErreurs();

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
