import { useEffect, useState } from 'react';
import { Platform, View, StyleSheet, ScrollView, KeyboardAvoidingView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { PieceVerification, Prestataire } from '@presta/types';
import { Screen, Typo, Button, EnTete, Chargement, Champ } from '../components';
import { radius, spacing, useTheme } from '../theme';
import { supabase } from '../lib/supabase';
import { useHauteurClavier } from '../lib/clavier';
import { PIECES, examinerVerification, useMonEquipe } from '../lib/verification';
import { Vignette } from './VerificationScreen';
import type { RootStackParamList } from '../navigation/types';
import { t } from '../lib/langue';

type Props = NativeStackScreenProps<RootStackParamList, 'ExamenVerification'>;

type Fiche = Prestataire & { categories: { label: string } | null };

/**
 * Examen d'un dossier : la fiche telle que les clients la verront, et les
 * pièces déposées. Valider publie la fiche ; refuser renvoie un motif au
 * prestataire, qui corrige et renvoie.
 */
export function ExamenVerificationScreen({ route, navigation }: Props) {
  const { prestataireId } = route.params;
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const clavier = useHauteurClavier();
  const [fiche, setFiche] = useState<Fiche | null | undefined>(undefined);
  const [pieces, setPieces] = useState<PieceVerification[]>([]);
  const [motif, setMotif] = useState('');
  const [decision, setDecision] = useState<'oui' | 'non' | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  // Consulter un dossier ne suffit pas pour le trancher (permission providers.validate).
  const { equipe, peut } = useMonEquipe();
  const peutDecider = peut('providers.validate');

  useEffect(() => {
    Promise.all([
      supabase.from('prestataires').select('*, categories(label)').eq('id', prestataireId).maybeSingle(),
      supabase.from('pieces_verification').select('*').eq('prestataire_id', prestataireId).order('created_at'),
    ]).then(([f, p]) => {
      setFiche((f.data as Fiche | null) ?? null);
      setPieces((p.data ?? []) as PieceVerification[]);
    });
  }, [prestataireId]);

  if (fiche === undefined) {
    return (
      <Screen>
        <EnTete titre={t('Dossier')} />
        <Chargement />
      </Screen>
    );
  }

  async function decider(valider: boolean) {
    setDecision(valider ? 'oui' : 'non');
    setErreur(null);
    const probleme = await examinerVerification(prestataireId, valider, motif);
    setDecision(null);
    if (probleme) setErreur(probleme);
    else navigation.goBack();
  }

  return (
    <Screen padded={false}>
      <KeyboardAvoidingView
        style={styles.plein}
        behavior={Platform.OS === 'android' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'android' ? insets.top : 0}
      >
        <ScrollView contentContainerStyle={styles.contenu} keyboardShouldPersistTaps="handled">
          <EnTete
            titre={fiche?.nom_entreprise ?? t('Dossier')}
            sousTitre={[fiche?.metier_libre || (fiche?.categories?.label ? t(fiche.categories.label) : null), fiche?.quartier ?? fiche?.ville].filter(Boolean).join(' · ')}
          />
          {fiche?.description ? (
            <View style={[styles.bloc, { backgroundColor: c.surface }]}>
              <Typo niveau="body">{fiche.description}</Typo>
            </View>
          ) : null}

          {PIECES.map((p) => {
            const deposees = pieces.filter((x) => x.type === p.type);
            if (!deposees.length && !p.requise) return null;
            return (
              <View key={p.type} style={styles.section}>
                <Typo niveau="headline">{p.titre}</Typo>
                {deposees.length ? (
                  deposees.map((piece) => <Vignette key={piece.id} piece={piece} grande examen />)
                ) : (
                  <Typo niveau="footnote" ton="erreur">
                    {t('Pièce manquante')}</Typo>
                )}
              </View>
            );
          })}

          <Champ
            libelle={t('Motif, en cas de refus')}
            value={motif}
            onChangeText={setMotif}
            placeholder={t('Ce que le prestataire doit corriger')}
            multiline
            maxLength={500}
            style={styles.long}
          />
        </ScrollView>

        <View style={[styles.action, { paddingBottom: (clavier || insets.bottom) + spacing.xs, borderTopColor: c.separateur, backgroundColor: c.fond }]}>
          {erreur ? (
            <Typo niveau="footnote" ton="erreur">
              {erreur}
            </Typo>
          ) : null}
          {equipe && !peutDecider ? (
            <Typo niveau="footnote" ton="secondaire">
              {t('Votre rôle permet de consulter ce dossier, pas de le valider.')}
            </Typo>
          ) : null}
          <View style={[styles.boutons, !peutDecider && { display: 'none' }]}>
            <View style={styles.plein}>
              <Button
                label={t('Valider')}
                icone="checkmark-circle-outline"
                loading={decision === 'oui'}
                disabled={decision !== null}
                onPress={() => decider(true)}
              />
            </View>
            <View style={styles.plein}>
              <Button
                variante="secondaire"
                label={t('Refuser')}
                loading={decision === 'non'}
                disabled={decision !== null}
                onPress={() => decider(false)}
              />
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  plein: { flex: 1 },
  contenu: { paddingHorizontal: spacing.ecran, paddingBottom: spacing.xl, gap: spacing.md },
  bloc: { borderRadius: radius.carte, padding: spacing.md },
  section: { gap: spacing.xs },
  long: { minHeight: 88, textAlignVertical: 'top' },
  boutons: { flexDirection: 'row', gap: spacing.xs },
  action: { paddingHorizontal: spacing.ecran, paddingTop: spacing.sm, gap: spacing.xs, borderTopWidth: StyleSheet.hairlineWidth },
});
