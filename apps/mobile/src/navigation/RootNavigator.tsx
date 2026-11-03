import { useCallback, useEffect, useRef } from 'react';
import { ActivityIndicator, View, StyleSheet } from 'react-native';
import { NavigationContainer, DefaultTheme, type NavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { StatusBar } from 'expo-status-bar';
import { useSession } from '../lib/useSession';
import { supabase } from '../lib/supabase';
import { langue } from '../lib/langue';
import { useOnboarding } from '../lib/onboarding';
import { useLienRecuperation } from '../lib/lienRecuperation';
import { usePush, type DestinationPush } from '../lib/push';
import { useNonLus } from '../lib/messagerie';
import { TabBar } from '../components';
import { useTheme } from '../theme';
import { AuthScreen } from '../screens/AuthScreen';
import { AccueilScreen } from '../screens/AccueilScreen';
import { FamillesScreen } from '../screens/FamillesScreen';
import { ResultatsScreen } from '../screens/ResultatsScreen';
import { MetiersScreen } from '../screens/MetiersScreen';
import { PrestatairesScreen } from '../screens/PrestatairesScreen';
import { ReservationsScreen } from '../screens/ReservationsScreen';
import { MessagesScreen } from '../screens/MessagesScreen';
import { FilScreen } from '../screens/FilScreen';
import { DevisScreen } from '../screens/DevisScreen';
import { VerificationScreen } from '../screens/VerificationScreen';
import { FavorisScreen } from '../screens/FavorisScreen';
import { ExamenVerificationsScreen } from '../screens/ExamenVerificationsScreen';
import { ExamenVerificationScreen } from '../screens/ExamenVerificationScreen';
import { SecondFacteurScreen } from '../screens/SecondFacteurScreen';
import { AdresseScreen } from '../screens/AdresseScreen';
import { ModifierProfilScreen } from '../screens/ModifierProfilScreen';
import { TelephoneScreen } from '../screens/TelephoneScreen';
import { MesDonneesScreen } from '../screens/MesDonneesScreen';
import { AvisScreen } from '../screens/AvisScreen';
import { LitigesScreen } from '../screens/LitigesScreen';
import { LitigeScreen } from '../screens/LitigeScreen';
import { ReglagesScreen } from '../screens/ReglagesScreen';
import { MotDePasseOublieScreen } from '../screens/MotDePasseOublieScreen';
import { NouveauMotDePasseScreen } from '../screens/NouveauMotDePasseScreen';
import { OnboardingScreen } from '../screens/OnboardingScreen';
import { StatistiquesScreen } from '../screens/StatistiquesScreen';
import { NumeroRequisScreen } from '../screens/NumeroRequisScreen';
import { prechargerProfil, useCoordonnees, viderProfil } from '../lib/profil';
import { NotificationsScreen } from '../screens/NotificationsScreen';
import { ReglagesNotificationsScreen } from '../screens/ReglagesNotificationsScreen';
import { AppareilsScreen } from '../screens/AppareilsScreen';
import { BlocagesScreen } from '../screens/BlocagesScreen';
import { ProfilScreen } from '../screens/ProfilScreen';
import { FicheScreen } from '../screens/FicheScreen';
import { DemandeScreen } from '../screens/DemandeScreen';
import { MaFicheScreen } from '../screens/MaFicheScreen';
import { MesDisponibilitesScreen } from '../screens/MesDisponibilitesScreen';
import { MesPrestationsScreen } from '../screens/MesPrestationsScreen';
import { PrestationScreen } from '../screens/PrestationScreen';
import type { OngletsParamList, RootStackParamList } from './types';

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tabs = createBottomTabNavigator<OngletsParamList>();

function Onglets() {
  const nonLus = useNonLus();
  return (
    // Les quatre vues préparent leurs données en arrière-plan. Sinon le premier
    // appui montrait la liste client avant le tableau de bord du prestataire,
    // ou « Créer ma fiche » avant de découvrir que sa fiche existe déjà.
    <Tabs.Navigator tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false, lazy: false }}>
      <Tabs.Screen name="Decouvrir" component={AccueilScreen} />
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
  const { c } = useTheme();
  // Attente de la restauration de session, pour éviter un basculement visible
  // des écrans connectés ; aucun écran n'exige pour autant un compte.
  const { session, loading } = useSession();
  const { vu, marquerVu } = useOnboarding();
  const compte = session?.user.id;
  // Numéro obligatoire : lu à la connexion. Une lecture en échec (hors ligne) ne bloque rien.
  const { contact, recharger: rechargerContact } = useCoordonnees(compte);

  // Notifications et push écrits par le serveur : dans la langue de
  // l'interface. Changer de langue relance l'application, donc repasse ici.
  useEffect(() => {
    if (compte) void supabase.rpc('definir_langue', { langue: langue() });
  }, [compte]);

  // Le profil est partagé ; les autres données sont maintenant chargées par
  // leurs onglets montés dès le départ, sans requêtes de préchargement en double.
  useEffect(() => {
    if (!compte) return viderProfil();
    prechargerProfil(compte);
  }, [compte]);
  const nav = useRef<NavigationContainerRef<RootStackParamList>>(null);

  // Lien reçu par e-mail : la session est posée, on va choisir le mot de passe.
  useLienRecuperation(useCallback(() => nav.current?.navigate('NouveauMotDePasse'), []));

  // Notification touchée : on ouvre ce qu'elle annonce, pas l'accueil.
  usePush(
    useCallback((destination: DestinationPush) => {
      if (destination.conversation_id) {
        return nav.current?.navigate('Fil', { conversationId: destination.conversation_id });
      }
      if (!destination.reservation_id) return nav.current?.navigate('Notifications');
      if (destination.type === 'prestation_terminee') {
        return nav.current?.navigate('Avis', { reservationId: destination.reservation_id });
      }
      nav.current?.navigate('Fil', { reservationId: destination.reservation_id });
    }, []),
  );

  const navTheme = {
    ...DefaultTheme,
    colors: { ...DefaultTheme.colors, background: c.fond, card: c.fond, text: c.texte, primary: c.cta, border: c.separateur },
  };

  if (loading || vu === undefined) {
    return (
      <View style={[styles.center, { backgroundColor: c.fond }]}>
        <ActivityIndicator color={c.laitonTexte} />
      </View>
    );
  }

  if (!vu) {
    return (
      <>
        <StatusBar style="dark" />
        <OnboardingScreen onTermine={marquerVu} />
      </>
    );
  }

  if (compte && contact && !contact.telephone) {
    return (
      <>
        <StatusBar style="dark" />
        <NumeroRequisScreen uid={compte} onEnregistre={rechargerContact} />
      </>
    );
  }

  return (
    <NavigationContainer theme={navTheme} ref={nav}>
      <StatusBar style="dark" />
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="Onglets" component={Onglets} />
        <Stack.Screen name="Familles" component={FamillesScreen} />
        <Stack.Screen name="Resultats" component={ResultatsScreen} />
        <Stack.Screen name="Metiers" component={MetiersScreen} />
        <Stack.Screen name="Prestataires" component={PrestatairesScreen} />
        <Stack.Screen name="Fiche" component={FicheScreen} />
        <Stack.Screen name="Demande" component={DemandeScreen} />
        <Stack.Screen name="MaFiche" component={MaFicheScreen} />
        <Stack.Screen name="MesDisponibilites" component={MesDisponibilitesScreen} />
        <Stack.Screen name="Statistiques" component={StatistiquesScreen} />
        <Stack.Screen name="MesPrestations" component={MesPrestationsScreen} />
        <Stack.Screen name="Prestation" component={PrestationScreen} />
        <Stack.Screen name="Fil" component={FilScreen} />
        <Stack.Screen name="Devis" component={DevisScreen} />
        <Stack.Screen name="Verification" component={VerificationScreen} />
        <Stack.Screen name="Favoris" component={FavorisScreen} />
        <Stack.Screen name="Verifications" component={ExamenVerificationsScreen} />
        <Stack.Screen name="ExamenVerification" component={ExamenVerificationScreen} />
        <Stack.Screen name="SecondFacteur" component={SecondFacteurScreen} />
        <Stack.Screen name="Avis" component={AvisScreen} />
        <Stack.Screen name="Litiges" component={LitigesScreen} />
        <Stack.Screen name="Litige" component={LitigeScreen} />
        <Stack.Screen name="Reglages" component={ReglagesScreen} />
        <Stack.Screen name="Adresse" component={AdresseScreen} />
        <Stack.Screen name="ModifierProfil" component={ModifierProfilScreen} />
        <Stack.Screen name="Telephone" component={TelephoneScreen} />
        <Stack.Screen name="MesDonnees" component={MesDonneesScreen} />
        <Stack.Screen name="MotDePasseOublie" component={MotDePasseOublieScreen} />
        <Stack.Screen name="NouveauMotDePasse" component={NouveauMotDePasseScreen} />
        <Stack.Screen name="Notifications" component={NotificationsScreen} />
        <Stack.Screen name="ReglagesNotifications" component={ReglagesNotificationsScreen} />
        <Stack.Screen name="Appareils" component={AppareilsScreen} />
        <Stack.Screen name="Blocages" component={BlocagesScreen} />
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
