import { useEffect, useState } from 'react';
import { Platform, View, StyleSheet, ScrollView, KeyboardAvoidingView, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Screen, Typo, Button, EnTete, Segment, Champ, Chargement, Icone } from '../components';
import { radius, spacing, useTheme } from '../theme';
import { chargerReservation, momentDemande, type ReservationListee } from '../lib/reservations';
import { chargerDevisEnCours, proposerDevis } from '../lib/propositions';
import { interlocuteur } from '../lib/messagerie';
import { useSession } from '../lib/useSession';
import { fcfa } from '../lib/format';
import type { RootStackParamList } from '../navigation/types';
import { useHauteurClavier } from '../lib/clavier';
import { t } from '../lib/langue';

type Props = NativeStackScreenProps<RootStackParamList, 'Devis'>;

type Ligne = { libelle: string; montant: string };

const VALIDITES = [
  { valeur: '3', libelle: t('3 jours') },
  { valeur: '7', libelle: t('7 jours') },
  { valeur: '14', libelle: t('14 jours') },
] as const;
type Validite = (typeof VALIDITES)[number]['valeur'];

const montantDe = (texte: string) => Number(texte.replace(/\D/g, '') || 0);

/**
 * Le devis du prestataire, en réponse à une demande : des lignes, un total, une
 * durée de validité. Le client l'accepte ou le refuse depuis la conversation.
 */
export function DevisScreen({ route, navigation }: Props) {
  const { reservationId } = route.params;
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const clavier = useHauteurClavier();
  const { session } = useSession();
  const [reservation, setReservation] = useState<ReservationListee | null | undefined>(undefined);
  const [lignes, setLignes] = useState<Ligne[]>([{ libelle: '', montant: '' }]);
  const [remplace, setRemplace] = useState(false);
  const [validite, setValidite] = useState<Validite>('7');
  const [message, setMessage] = useState('');
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([chargerReservation(reservationId), chargerDevisEnCours(reservationId)]).then(([r, enCours]) => {
      setReservation(r);
      if (enCours) {
        // Modifier un devis, c'est en envoyer un nouveau à partir du précédent.
        setRemplace(true);
        setLignes(enCours.lignes.map((l) => ({ libelle: l.libelle, montant: String(l.montant_fcfa) })));
        setMessage(enCours.message ?? '');
      } else if (r) {
        // Première version : ce que le client a demandé, au prix estimé.
        const premiere: Ligne[] = [
          {
            libelle: r.prestation_titre ?? r.categorie ?? t('Prestation'),
            montant: r.estimation_fcfa ? String(r.estimation_fcfa) : '',
          },
        ];
        setLignes(premiere);
      }
    });
  }, [reservationId]);

  if (reservation === undefined) {
    return (
      <Screen>
        <EnTete titre={t('Devis')} />
        <Chargement />
      </Screen>
    );
  }

  const total = lignes.reduce((s, l) => s + montantDe(l.montant), 0);
  const changer = (i: number, champ: keyof Ligne, valeur: string) =>
    setLignes((x) => x.map((l, j) => (j === i ? { ...l, [champ]: valeur } : l)));

  async function envoyer() {
    const propres = lignes
      .map((l) => ({ libelle: l.libelle.trim(), montant_fcfa: montantDe(l.montant) }))
      .filter((l) => l.libelle || l.montant_fcfa);
    if (propres.length === 0 || propres.some((l) => !l.libelle)) {
      setErreur(t('Chaque ligne a besoin d’un libellé et d’un montant.'));
      return;
    }
    if (total <= 0) {
      setErreur(t('Le total du devis doit être supérieur à zéro.'));
      return;
    }
    setEnvoi(true);
    setErreur(null);
    const probleme = await proposerDevis(reservationId, propres, message, Number(validite));
    setEnvoi(false);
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
            titre={remplace ? t('Modifier le devis') : t('Envoyer un devis')}
            sousTitre={
              reservation
                ? [interlocuteur(reservation, session?.user.id), momentDemande(reservation)].join(' · ')
                : undefined
            }
          />
          {remplace ? (
            <Typo niveau="footnote" ton="secondaire">
              {t('Le devis déjà envoyé sera remplacé par celui-ci.')}</Typo>
          ) : null}

          <View style={styles.section}>
            <Typo niveau="title3">{t('Détail')}</Typo>
            {lignes.map((l, i) => (
              <View key={i} style={[styles.ligne, { backgroundColor: c.surface }]}>
                <View style={styles.plein}>
                  <Champ
                    libelle={t('Ligne {n}', { n: i + 1 })}
                    value={l.libelle}
                    onChangeText={(t) => changer(i, 'libelle', t)}
                    placeholder={t('Repas pour 80 personnes')}
                    maxLength={120}
                  />
                  <Champ
                    value={l.montant}
                    onChangeText={(t) => changer(i, 'montant', t.replace(/\D/g, ''))}
                    placeholder={t('Montant en FCFA')}
                    keyboardType="number-pad"
                    maxLength={8}
                  />
                </View>
                {lignes.length > 1 ? (
                  <Pressable
                    onPress={() => setLignes((x) => x.filter((_, j) => j !== i))}
                    accessibilityRole="button"
                    accessibilityLabel={t('Retirer la ligne {n}', { n: i + 1 })}
                    hitSlop={8}
                  >
                    <Icone nom="trash-outline" taille={20} couleur={c.texteTertiaire} />
                  </Pressable>
                ) : null}
              </View>
            ))}
            {lignes.length < 20 ? (
              <Button
                label={t('Ajouter une ligne')}
                variante="discret"
                icone="add"
                compact
                onPress={() => setLignes((x) => [...x, { libelle: '', montant: '' }])}
              />
            ) : null}
          </View>

          <View style={styles.section}>
            <Typo niveau="title3">{t('Valable')}</Typo>
            <Segment options={[...VALIDITES]} valeur={validite} onChange={setValidite} />
          </View>

          <Champ
            libelle={t('Message au client')}
            value={message}
            onChangeText={setMessage}
            placeholder={t('Conditions, ce qui est compris ou non')}
            multiline
            maxLength={1000}
            style={styles.long}
          />
        </ScrollView>

        <View style={[styles.action, { paddingBottom: (clavier || insets.bottom) + spacing.xs, borderTopColor: c.separateur, backgroundColor: c.fond }]}>
          <View style={[styles.recap, { backgroundColor: c.surface }]}>
            <Typo niveau="subheadline" chiffres>
              {t('Total : {prix}', { prix: fcfa(total) })}
            </Typo>
          </View>
          {erreur ? (
            <Typo niveau="footnote" ton="erreur">
              {erreur}
            </Typo>
          ) : null}
          <Button label={remplace ? t('Envoyer le nouveau devis') : t('Envoyer le devis')} onPress={envoyer} loading={envoi} />
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  plein: { flex: 1, gap: spacing.xs },
  contenu: { paddingHorizontal: spacing.ecran, paddingBottom: spacing.xl, gap: spacing.md },
  section: { gap: spacing.xs, marginTop: spacing.xs },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radius.carte, padding: spacing.sm },
  long: { minHeight: 88, textAlignVertical: 'top' },
  action: { paddingHorizontal: spacing.ecran, paddingTop: spacing.sm, gap: spacing.xs, borderTopWidth: StyleSheet.hairlineWidth },
  recap: { borderRadius: radius.champ, paddingHorizontal: spacing.md, paddingVertical: spacing.xs, gap: 2 },
});
