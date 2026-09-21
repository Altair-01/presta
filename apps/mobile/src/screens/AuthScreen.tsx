import { useState } from 'react';
import {
  View,
  TextInput,
  StyleSheet,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { identifiants, type RoleInscription } from '@presta/schemas';
import { Screen, Typo, Button } from '../components';
import { theme, fonts } from '../theme';
import { supabase } from '../lib/supabase';
import type { RootStackParamList } from '../navigation/types';

type Role = RoleInscription;
type Mode = 'signin' | 'signup';
type Props = NativeStackScreenProps<RootStackParamList, 'Auth'>;

const ROLES: { value: Role; label: string; hint: string }[] = [
  { value: 'client', label: 'Je réserve', hint: 'Je cherche un prestataire' },
  { value: 'prestataire', label: 'Je suis prestataire', hint: 'Je propose mes services' },
];

export function AuthScreen({ navigation }: Props) {
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Role>('client');
  const [loading, setLoading] = useState(false);

  async function submit() {
    // Validation côté client — jamais de donnée non validée envoyée au backend.
    const parsed = identifiants.safeParse({ email, password, role });
    if (!parsed.success) {
      Alert.alert('Vérifie tes informations', parsed.error.issues[0].message);
      return;
    }
    setLoading(true);
    const { email: mail, password: pass, role: choix } = parsed.data;

    if (mode === 'signin') {
      const { error } = await supabase.auth.signInWithPassword({ email: mail, password: pass });
      setLoading(false);
      if (error) {
        Alert.alert('Connexion impossible', error.message);
        return;
      }
      navigation.goBack();
      return;
    }

    // Le rôle voyage dans les métadonnées ; c'est le trigger handle_new_user
    // qui tranche, avec une liste blanche (client/prestataire uniquement).
    const { data, error } = await supabase.auth.signUp({
      email: mail,
      password: pass,
      options: { data: { role: choix } },
    });
    setLoading(false);

    if (error) {
      Alert.alert('Inscription impossible', error.message);
      return;
    }
    // Sans confirmation par e-mail, Supabase ouvre directement une session :
    // on referme et l'utilisateur reprend où il en était.
    if (data.session) {
      navigation.goBack();
      return;
    }
    Alert.alert(
      'Compte créé',
      'Vérifie ta boîte mail pour confirmer ton adresse, puis connecte-toi.',
    );
    setMode('signin');
  }

  return (
    <Screen scroll>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.wrap}
      >
        <View style={styles.header}>
          <Typo variant="display" color={theme.colors.bone}>
            Presta
          </Typo>
          <Typo variant="body" color={theme.colors.boneDim} style={styles.tagline}>
            Les meilleurs prestataires du Sénégal, au bon moment.
          </Typo>
        </View>

        <View style={styles.form}>
          <Typo variant="caption" color={theme.colors.brassSoft} style={styles.label}>
            E-MAIL
          </Typo>
          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder="vous@exemple.sn"
            placeholderTextColor={theme.colors.boneDim}
            autoCapitalize="none"
            keyboardType="email-address"
            autoComplete="email"
            style={styles.input}
          />

          <Typo variant="caption" color={theme.colors.brassSoft} style={styles.label}>
            MOT DE PASSE
          </Typo>
          <TextInput
            value={password}
            onChangeText={setPassword}
            placeholder="••••••••"
            placeholderTextColor={theme.colors.boneDim}
            secureTextEntry
            autoComplete="password"
            style={styles.input}
          />

          {mode === 'signup' && (
            <>
              <Typo variant="caption" color={theme.colors.brassSoft} style={styles.label}>
                JE M'INSCRIS COMME
              </Typo>
              <View style={styles.roles}>
                {ROLES.map((option) => {
                  const selected = option.value === role;
                  return (
                    <Pressable
                      key={option.value}
                      onPress={() => setRole(option.value)}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      accessibilityLabel={`${option.label}. ${option.hint}`}
                      style={[styles.roleCard, selected && styles.roleCardSelected]}
                    >
                      <Typo
                        variant="bodySm"
                        color={selected ? theme.colors.bone : theme.colors.boneDim}
                        style={styles.roleLabel}
                      >
                        {option.label}
                      </Typo>
                      <Typo variant="caption" color={theme.colors.boneDim}>
                        {option.hint}
                      </Typo>
                    </Pressable>
                  );
                })}
              </View>
            </>
          )}

          <View style={styles.action}>
            <Button
              label={mode === 'signin' ? 'Se connecter' : 'Créer mon compte'}
              onPress={submit}
              loading={loading}
            />
          </View>

          <View style={styles.switch}>
            <Button
              variant="ghost"
              label={
                mode === 'signin'
                  ? "Pas encore de compte ? S'inscrire"
                  : 'Déjà un compte ? Se connecter'
              }
              onPress={() => setMode(mode === 'signin' ? 'signup' : 'signin')}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'center', paddingVertical: theme.spacing.xxxl },
  header: { marginBottom: theme.spacing.xxxl },
  tagline: { marginTop: theme.spacing.sm },
  form: { gap: theme.spacing.xs },
  label: { marginTop: theme.spacing.lg, marginBottom: theme.spacing.xs, letterSpacing: 1.5 },
  input: {
    backgroundColor: theme.colors.indigo800,
    borderWidth: 1,
    borderColor: theme.colors.line,
    borderRadius: theme.radius.md,
    paddingHorizontal: theme.spacing.lg,
    paddingVertical: 14,
    color: theme.colors.bone,
    fontFamily: fonts.sans,
    fontSize: theme.fontSize.body,
  },
  roles: { flexDirection: 'row', gap: theme.spacing.md },
  roleCard: {
    flex: 1,
    backgroundColor: theme.colors.indigo800,
    borderWidth: 1,
    borderColor: theme.colors.line,
    borderRadius: theme.radius.md,
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.md,
  },
  roleCardSelected: { borderColor: theme.colors.brass, backgroundColor: theme.colors.card },
  roleLabel: { marginBottom: 2 },
  action: { marginTop: theme.spacing.xl },
  switch: { marginTop: theme.spacing.md },
});
