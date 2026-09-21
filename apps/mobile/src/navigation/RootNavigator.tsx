import { ActivityIndicator, View, StyleSheet } from 'react-native';
import { NavigationContainer, DarkTheme, DefaultTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { StatusBar } from 'expo-status-bar';
import { useSession } from '../lib/useSession';
import { useNonLus } from '../lib/messagerie';
import { TabBar } from '../components';
import { useTheme } from '../theme';
import { AuthScreen } from '../screens/AuthScreen';
import { CatalogueScreen } from '../screens/CatalogueScreen';
import { MetiersScreen } from '../screens/MetiersScreen';
import { PrestatairesScreen } from '../screens/PrestatairesScreen';
import { ReservationsScreen } from '../screens/ReservationsScreen';
import { MessagesScreen } from '../screens/MessagesScreen';
import { FilScreen } from '../screens/FilScreen';
import { NotificationsScreen } from '../screens/NotificationsScreen';
import { ProfilScreen } from '../screens/ProfilScreen';
import type { OngletsParamList, RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tabs = createBottomTabNavigator<OngletsParamList>();

function Onglets() {
  const nonLus = useNonLus();
  return (
    <Tabs.Navigator tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="Decouvrir" component={CatalogueScreen} />
      <Tabs.Screen name="Reservations" component={ReservationsScreen} />
      <Tabs.Screen
        name="Messages"
        component={MessagesScreen}
        options={{ tabBarBadge: nonLus > 0 ? (nonLus > 99 ? '99+' : nonLus) : undefined }}
      />
      <Tabs.Screen name="Profil" component={ProfilScreen} />
    </Tabs.Navigator>
  );
}

export function RootNavigator() {
  const { c, scheme } = useTheme();
  // Attente de la restauration de session, pour éviter un basculement visible
  // des écrans connectés ; aucun écran n'exige pour autant un compte.
  const { loading } = useSession();

  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const navTheme = {
    ...base,
    colors: { ...base.colors, background: c.fond, card: c.fond, text: c.texte, primary: c.cta, border: c.separateur },
  };

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: c.fond }]}>
        <ActivityIndicator color={c.laitonTexte} />
      </View>
    );
  }

  return (
    <NavigationContainer theme={navTheme}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="Onglets" component={Onglets} />
        <Stack.Screen name="Metiers" component={MetiersScreen} />
        <Stack.Screen name="Prestataires" component={PrestatairesScreen} />
        <Stack.Screen name="Fil" component={FilScreen} />
        <Stack.Screen name="Notifications" component={NotificationsScreen} />
        {/* 'modal' : feuille de page sur iOS. 'formSheet' laissait le
            contenu vide (react-native-screens, nouvelle architecture). */}
        <Stack.Screen name="Auth" component={AuthScreen} options={{ presentation: 'modal' }} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
