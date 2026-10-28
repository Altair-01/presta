import { useEffect, useState } from 'react';
import { View, Pressable, StyleSheet, ScrollView } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { reprise } from '@presta/schemas';
import type { PrestationAvecOptions } from '@presta/types';
import { supabase } from '../lib/supabase';
import { Screen, Typo, EnTete, Chargement, Icone } from '../components';
import { radius, spacing, useTheme } from '../theme';
import { usePrestations, prixAffiche, dureeAffichee, ACTION_PAR_MECANIQUE, LIBELLES_FORME } from '../lib/prestations';
import { DemandeLibre } from './DemandeLibre';
import { DemandePrestation } from './DemandePrestation';
import type { RootStackParamList } from '../navigation/types';
import { t, tc } from '../lib/langue';

type Props = NativeStackScreenProps<RootStackParamList, 'Demande'>;

type Ancienne = {
  prestation_id: string | null;
  prestation_titre: string | null;
  reponses: unknown;
  options_choisies: unknown;
  quantite: number | null;
  date_evenement: string;
};

/**
 * Point d'entrée d'une demande. Une fiche sans prestation garde l'ancienne
 * demande libre ; une fiche qui en propose plusieurs fait d'abord choisir ;
 * une seule, et on y va directement.
 */
export function DemandeScreen({ route, navigation }: Props) {
  const { prestataireId, prestationId, date, depuis } = route.params;
  const { prestations } = usePrestations(prestataireId);
  const [choisie, setChoisie] = useState<string | undefined>(prestationId);
  // « Réserver à nouveau » (P1-4) : la réservation passée, lue sous les règles d'accès (le client
  // ne retrouve que les siennes). undefined pendant le chargement.
  const [ancienne, setAncienne] = useState<Ancienne | null | undefined>(depuis ? undefined : null);
  useEffect(() => {
    if (!depuis) return;
    supabase
      .from('reservations')
      .select('prestation_id, prestation_titre, reponses, options_choisies, quantite, date_evenement')
      .eq('id', depuis)
      .eq('prestataire_id', prestataireId)
      .maybeSingle()
      .then(({ data }) => {
        const a = (data ?? null) as Ancienne | null;
        setAncienne(a);
        if (a?.prestation_id) setChoisie((c) => c ?? a.prestation_id ?? undefined);
      });
  }, [depuis, prestataireId]);

  // Sans titre ni indicateur immédiat : le formulaire (ou le choix de la prestation) arrive en
  // général avant la fin de l'animation, et ne doit pas suivre une première page « Votre demande ».
  if (prestations === undefined || ancienne === undefined) {
    return (
      <Screen>
        <EnTete titre="" />
        <Chargement differe />
      </Screen>
    );
  }

  const actives = prestations.filter((p) => p.actif);
  if (actives.length === 0) return <DemandeLibre prestataireId={prestataireId} navigation={navigation} date={date} />;

  const prestation = actives.find((p) => p.id === choisie) ?? (actives.length === 1 ? actives[0] : undefined);
  const plusProposee = !!ancienne?.prestation_id && !actives.some((p) => p.id === ancienne.prestation_id);
  if (!prestation) {
    return (
      <ChoixPrestation
        prestations={actives}
        onChoisir={setChoisie}
        avertissement={
          plusProposee
            ? t('« {prestation} » n’est plus proposée par ce prestataire : choisissez une autre prestation.', { prestation: tc(ancienne?.prestation_titre ?? '') })
            : undefined
        }
      />
    );
  }

  return (
    <DemandePrestation
      prestataireId={prestataireId}
      prestation={prestation}
      navigation={navigation}
      date={date}
      reprise={ancienne ? reprise(ancienne, prestation) ?? undefined : undefined}
      onChanger={actives.length > 1 ? () => setChoisie(undefined) : undefined}
    />
  );
}

function ChoixPrestation({
  prestations,
  onChoisir,
  avertissement,
}: {
  prestations: PrestationAvecOptions[];
  onChoisir: (id: string) => void;
  /** « Réserver à nouveau » d'une prestation qui n'est plus proposée. */
  avertissement?: string;
}) {
  const { c } = useTheme();
  return (
    <Screen padded={false}>
      <ScrollView contentContainerStyle={styles.contenu}>
        <EnTete titre={t('Quelle prestation ?')} sousTitre={t('Chacune a son prix et sa façon de réserver.')} />
        {avertissement ? (
          <Typo niveau="footnote" ton="secondaire">
            {avertissement}
          </Typo>
        ) : null}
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
