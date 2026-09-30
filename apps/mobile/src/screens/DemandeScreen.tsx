import { useState } from 'react';
import { View, Pressable, StyleSheet, ScrollView } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { PrestationAvecOptions } from '@presta/types';
import { Screen, Typo, EnTete, Chargement, Icone } from '../components';
import { radius, spacing, useTheme } from '../theme';
import { usePrestations, prixAffiche, dureeAffichee, ACTION_PAR_MECANIQUE, LIBELLES_FORME } from '../lib/prestations';
import { DemandeLibre } from './DemandeLibre';
import { DemandePrestation } from './DemandePrestation';
import type { RootStackParamList } from '../navigation/types';
import { t, tc } from '../lib/langue';

type Props = NativeStackScreenProps<RootStackParamList, 'Demande'>;

/**
 * Point d'entrée d'une demande. Une fiche sans prestation garde l'ancienne
 * demande libre ; une fiche qui en propose plusieurs fait d'abord choisir ;
 * une seule, et on y va directement.
 */
export function DemandeScreen({ route, navigation }: Props) {
  const { prestataireId, prestationId, date } = route.params;
  const { prestations } = usePrestations(prestataireId);
  const [choisie, setChoisie] = useState<string | undefined>(prestationId);

  if (prestations === undefined) {
    return (
      <Screen>
        <EnTete titre={t('Votre demande')} />
        <Chargement />
      </Screen>
    );
  }

  const actives = prestations.filter((p) => p.actif);
  if (actives.length === 0) return <DemandeLibre prestataireId={prestataireId} navigation={navigation} date={date} />;

  const prestation = actives.find((p) => p.id === choisie) ?? (actives.length === 1 ? actives[0] : undefined);
  if (!prestation) return <ChoixPrestation prestations={actives} onChoisir={setChoisie} />;

  return (
    <DemandePrestation
      prestataireId={prestataireId}
      prestation={prestation}
      navigation={navigation}
      date={date}
      onChanger={actives.length > 1 ? () => setChoisie(undefined) : undefined}
    />
  );
}

function ChoixPrestation({
  prestations,
  onChoisir,
}: {
  prestations: PrestationAvecOptions[];
  onChoisir: (id: string) => void;
}) {
  const { c } = useTheme();
  return (
    <Screen padded={false}>
      <ScrollView contentContainerStyle={styles.contenu}>
        <EnTete titre={t('Quelle prestation ?')} sousTitre={t('Chacune a son prix et sa façon de réserver.')} />
        {prestations.map((p) => (
          <Pressable
            key={p.id}
            accessibilityRole="button"
            accessibilityLabel={`${tc(p.titre)}, ${prixAffiche(p)}`}
            onPress={() => onChoisir(p.id)}
            style={({ pressed }) => [styles.carte, { backgroundColor: pressed ? c.surfaceAlt : c.surface }]}
          >
            <View style={styles.plein}>
              <Typo niveau="headline">{tc(p.titre)}</Typo>
              <Typo niveau="subheadline" ton="laiton" chiffres>
                {prixAffiche(p)}
              </Typo>
              <Typo niveau="footnote" ton="tertiaire">
                {[LIBELLES_FORME[p.forme], dureeAffichee(p.duree_minutes), ACTION_PAR_MECANIQUE[p.mecanique]]
                  .filter(Boolean)
                  .join(' · ')}
              </Typo>
            </View>
            <Icone nom="chevron-forward" taille={18} couleur={c.texteTertiaire} />
          </Pressable>
        ))}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  contenu: { paddingHorizontal: spacing.ecran, paddingBottom: spacing.xxl, gap: spacing.sm },
  carte: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radius.carte, padding: spacing.md },
  plein: { flex: 1, gap: 2 },
});
