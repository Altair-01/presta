import { useState } from 'react';
import { View, TextInput, StyleSheet, Alert, KeyboardAvoidingView, Platform } from 'react-native';
import { z } from 'zod';
import { Screen, Typo, Button } from '../components';
import { theme, fonts } from '../theme';
import { supabase } from '../lib/supabase';

// Validation côté client — jamais de donnée non validée envoyée au backend.
const credentials = z.object({
  email: z.string().email("Adresse e-mail invalide"),
  password: z.string().min(8, 'Mot de passe : 8 caractères minimum'),
});

type Mode = 'signin' | 'signup';

export function AuthScreen() {
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  async function submit() {
    const parsed = credentials.safeParse({ email: email.trim(), password });
    if (!parsed.success) {
      Alert.alert('Vérifie tes informations', parsed.error.issues[0].message);
      return;
    }
    setLoading(true);
    const { email: mail, password: pass } = parsed.data;
    const { error } =
      mode === 'signin'
        ? await supabase.auth.signInWithPassword({ email: mail, password: pass })
        : await supabase.auth.signUp({ email: mail, password: pass });
    setLoading(false);

    if (error) {
      Alert.alert('Connexion impossible', error.message);
      return;
    }
    if (mode === 'signup') {
      Alert.alert(
        'Compte créé',
        'Vérifie ta boîte mail pour confirmer ton adresse, puis connecte-toi.',
      );
      setMode('signin');
    }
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
  action: { marginTop: theme.spacing.xl },
  switch: { marginTop: theme.spacing.md },
});
