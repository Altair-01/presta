import { ActivityIndicator, View, StyleSheet } from 'react-native';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useSession } from '../lib/useSession';
import { AuthScreen } from '../screens/AuthScreen';
import { CatalogueScreen } from '../screens/CatalogueScreen';
import { MetiersScreen } from '../screens/MetiersScreen';
import { PrestatairesScreen } from '../screens/PrestatairesScreen';
import { theme } from '../theme';
import type { RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();

const navTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: theme.colors.indigo900,
    card: theme.colors.indigo900,
    text: theme.colors.bone,
    primary: theme.colors.bloom,
    border: theme.colors.line,
  },
};

export function RootNavigator() {
  // On attend la restauration de session pour éviter un basculement visible du
  // bouton de connexion, mais le catalogue s'ouvre sans compte : l'écran
  // d'authentification n'est plus une barrière d'entrée.
  const { loading } = useSession();

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={theme.colors.brassSoft} />
      </View>
    );
  }

  return (
    <NavigationContainer theme={navTheme}>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="Catalogue" component={CatalogueScreen} />
        <Stack.Screen name="Metiers" component={MetiersScreen} />
        <Stack.Screen name="Prestataires" component={PrestatairesScreen} />
        <Stack.Screen
          name="Auth"
          component={AuthScreen}
          options={{ presentation: 'modal' }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.colors.indigo900,
  },
});
