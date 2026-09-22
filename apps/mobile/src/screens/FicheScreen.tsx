import { useEffect, useState } from 'react';
import { View, StyleSheet, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { Prestataire, PrestataireNotes } from '@presta/types';
import { Screen, Typo, Button, EnTete, BadgeVerifie, Chip, Etat, Chargement, Icone } from '../components';
import { radius, spacing, useTheme } from '../theme';
import { supabase } from '../lib/supabase';
import { useSession } from '../lib/useSession';
import { fcfa } from '../lib/format';
import type { RootStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'Fiche'>;
type Fiche = Prestataire & { categories: { label: string } | null };

export function FicheScreen({ route, navigation }: Props) {
  const { prestataireId } = route.params;
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { session } = useSession();
  const [fiche, setFiche] = useState<Fiche | null | undefined>(undefined);
  const [notes, setNotes] = useState<PrestataireNotes | null>(null);

  useEffect(() => {
    supabase
      .from('prestataires')
      .select('*, categories(label)')
      .eq('id', prestataireId)
      .maybeSingle()
      .then(({ data }) => setFiche((data as Fiche | null) ?? null));
    supabase
      .from('prestataires_notes')
      .select('*')
      .eq('prestataire_id', prestataireId)
      .maybeSingle()
      .then(({ data }) => setNotes(data));
  }, [prestataireId]);

  if (fiche === undefined) {
    return (
      <Screen>
        <EnTete titre="" />
        <Chargement />
      </Screen>
    );
  }
  if (fiche === null) {
    return (
      <Screen>
        <EnTete titre="Prestataire" />
        <Etat icone="alert-circle-outline" titre="Fiche introuvable" explication="Ce profil n’est plus publié." />
      </Screen>
    );
  }

  const estProprietaire = fiche.profil_id === session?.user.id;
  const nbAvis = Number(notes?.nb_avis ?? 0);
  const lieu = [fiche.quartier, fiche.ville].filter(Boolean).join(', ');

  return (
    <Screen padded={false}>
      <ScrollView contentContainerStyle={styles.contenu}>
        <EnTete titre={fiche.nom_entreprise} sousTitre={[fiche.categories?.label, lieu].filter(Boolean).join(' · ')} />

        <View style={styles.ligne}>
          {nbAvis > 0 ? (
            <View style={styles.note}>
              <Icone nom="star" taille={16} couleur={c.laiton} />
              <Typo niveau="headline" chiffres>
                {Number(notes?.note_moyenne).toLocaleString('fr-FR', { minimumFractionDigits: 1 })}
              </Typo>
              <Typo niveau="subheadline" ton="secondaire">
                · {nbAvis} avis
              </Typo>
            </View>
          ) : (
            <Typo niveau="subheadline" ton="secondaire">
              Nouveau sur Presta Konnect
            </Typo>
          )}
        </View>

        {fiche.verifie ? <BadgeVerifie taille="bandeau" depuis={fiche.verifie_at} /> : null}

        {fiche.a_partir_de_fcfa !== null ? (
          <View style={[styles.bloc, { backgroundColor: c.surface }]}>
            <Typo niveau="footnote" ton="secondaire">
              Tarif indicatif
            </Typo>
            <Typo niveau="title2" ton="laiton" chiffres>
              à partir de {fcfa(fiche.a_partir_de_fcfa)}
            </Typo>
          </View>
        ) : null}

        {fiche.description ? (
          <View style={styles.section}>
            <Typo niveau="title3">Présentation</Typo>
            <Typo niveau="body" ton="secondaire">
              {fiche.description}
            </Typo>
          </View>
        ) : null}

        {fiche.zones_intervention.length > 0 ? (
          <View style={styles.section}>
            <Typo niveau="title3">Zone d’intervention</Typo>
            <View style={styles.chips}>
              {fiche.zones_intervention.map((z) => (
                <Chip key={z} libelle={z} />
              ))}
            </View>
          </View>
        ) : null}
      </ScrollView>

      {!estProprietaire ? (
        <View style={[styles.action, { paddingBottom: insets.bottom + spacing.xs, borderTopColor: c.separateur, backgroundColor: c.fond }]}>
          <Button
            label="Demander une réservation"
            onPress={() => navigation.navigate('Demande', { prestataireId })}
          />
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  contenu: { paddingHorizontal: spacing.ecran, paddingBottom: spacing.xxl, gap: spacing.md },
  ligne: { flexDirection: 'row', alignItems: 'center' },
  note: { flexDirection: 'row', alignItems: 'center', gap: spacing.xxs },
  bloc: { borderRadius: radius.carte, padding: spacing.md, gap: 2 },
  section: { gap: spacing.xs, marginTop: spacing.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  action: { paddingHorizontal: spacing.ecran, paddingTop: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth },
});
