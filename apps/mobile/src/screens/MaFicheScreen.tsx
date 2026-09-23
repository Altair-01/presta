import { useEffect, useMemo, useState } from 'react';
import { View, StyleSheet, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { fichePrestataire } from '@presta/schemas';
import { Screen, Typo, Button, EnTete, Champ, Chip, Chargement, BadgeVerifie } from '../components';
import { radius, spacing, useTheme } from '../theme';
import { supabase } from '../lib/supabase';
import { useMaFiche } from '../lib/prestataire';
import { useCatalogue, sansAccent } from '../lib/catalogue';
import { useRegions } from '../lib/regions';
import type { RootStackParamList } from '../navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'MaFiche'>;

/** Création et édition de la fiche publique. Le badge vérifié est en lecture seule. */
export function MaFicheScreen({ navigation }: Props) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { fiche, uid } = useMaFiche();
  const { familles } = useCatalogue();
  const regions = useRegions();

  const [nom, setNom] = useState('');
  const [metierId, setMetierId] = useState<string | null>(null);
  const [recherche, setRecherche] = useState('');
  const [description, setDescription] = useState('');
  const [quartier, setQuartier] = useState('');
  const [ville, setVille] = useState('Dakar');
  const [region, setRegion] = useState('dakar');
  const [tarif, setTarif] = useState('');
  const [zones, setZones] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  useEffect(() => {
    if (!fiche) return;
    setNom(fiche.nom_entreprise);
    setMetierId(fiche.category_id);
    setDescription(fiche.description ?? '');
    setQuartier(fiche.quartier ?? '');
    setRegion(fiche.region);
    setVille(fiche.ville ?? '');
    setTarif(fiche.a_partir_de_fcfa === null ? '' : String(fiche.a_partir_de_fcfa));
    setZones(fiche.zones_intervention.join(', '));
  }, [fiche]);

  const metiers = useMemo(
    () => (familles ?? []).flatMap((f) => f.metiers.map((m) => ({ ...m, famille: f.label }))),
    [familles],
  );
  const metierChoisi = metiers.find((m) => m.id === metierId);
  const terme = sansAccent(recherche.trim());
  const suggestions = terme.length >= 2 ? metiers.filter((m) => sansAccent(m.label).includes(terme)).slice(0, 8) : [];

  async function enregistrer() {
    const saisie = fichePrestataire.safeParse({
      nom_entreprise: nom,
      category_id: metierId ?? '',
      region,
      description: description.trim() || undefined,
      quartier: quartier.trim() || undefined,
      ville: ville.trim() || undefined,
      a_partir_de_fcfa: tarif ? Number(tarif) : undefined,
      zones_intervention: zones.split(',').map((z) => z.trim()).filter(Boolean),
    });
    if (!saisie.success) return setErreur(saisie.error.issues[0].message);
    if (!uid) return;

    setEnvoi(true);
    setErreur(null);
    const valeurs = {
      ...saisie.data,
      description: saisie.data.description ?? null,
      quartier: saisie.data.quartier ?? null,
      ville: saisie.data.ville ?? null,
      a_partir_de_fcfa: saisie.data.a_partir_de_fcfa ?? null,
    };
    const { error } = fiche
      ? await supabase.from('prestataires').update(valeurs).eq('id', fiche.id)
      : await supabase.from('prestataires').insert({ ...valeurs, profil_id: uid });
    setEnvoi(false);

    if (error) return setErreur('Fiche non enregistrée. Vérifiez votre connexion, puis réessayez.');
    navigation.goBack();
  }

  if (fiche === undefined) {
    return (
      <Screen>
        <EnTete titre="Ma fiche" />
        <Chargement />
      </Screen>
    );
  }

  return (
    <Screen padded={false}>
      <KeyboardAvoidingView style={styles.plein} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.contenu} keyboardShouldPersistTaps="handled">
          <EnTete
            titre={fiche ? 'Ma fiche' : 'Créer ma fiche'}
            sousTitre="Ce que les clients voient avant de vous réserver."
          />

          {fiche?.verifie ? (
            <>
              <BadgeVerifie taille="bandeau" depuis={fiche.verifie_at} />
              <Typo niveau="footnote" ton="secondaire">
                Changer votre nom d’entreprise, votre métier ou votre région remet la fiche en vérification : le badge
                garantit ce que l’équipe a contrôlé.
              </Typo>
            </>
          ) : fiche ? (
            <View style={[styles.info, { backgroundColor: c.surface }]}>
              <Typo niveau="subheadline" ton="secondaire">
                Votre fiche est en cours de vérification. Elle sera publiée dès que l’équipe aura validé votre profil.
              </Typo>
            </View>
          ) : null}

          <Champ libelle="Nom d’entreprise" value={nom} onChangeText={setNom} placeholder="Atelier Ndaari" maxLength={120} />

          <View style={styles.bloc}>
            <Typo niveau="footnote" ton="secondaire">
              Métier
            </Typo>
            {metierChoisi ? (
              <View style={styles.chips}>
                <Chip libelle={metierChoisi.label} actif onPress={() => setMetierId(null)} />
                <Typo niveau="footnote" ton="tertiaire" style={styles.famille}>
                  {metierChoisi.famille} · touchez pour changer
                </Typo>
              </View>
            ) : (
              <>
                <Champ icone="search" value={recherche} onChangeText={setRecherche} placeholder="Chercher votre métier" autoCorrect={false} />
                <View style={styles.chips}>
                  {suggestions.map((m) => (
                    <Chip
                      key={m.id}
                      libelle={m.label}
                      onPress={() => {
                        setMetierId(m.id);
                        setRecherche('');
                      }}
                    />
                  ))}
                </View>
              </>
            )}
          </View>

          <View style={styles.bloc}>
            <Typo niveau="footnote" ton="secondaire">
              Région
            </Typo>
            <View style={styles.chips}>
              {(regions ?? []).map((r) => (
                <Chip key={r.code} libelle={r.nom} actif={r.code === region} onPress={() => setRegion(r.code)} />
              ))}
            </View>
          </View>

          <Champ
            libelle="Présentation"
            value={description}
            onChangeText={setDescription}
            placeholder="Vos réalisations, votre style, ce qui est inclus"
            multiline
            maxLength={2000}
            style={styles.multiligne}
          />
          <View style={styles.ligne}>
            <View style={styles.plein}>
              <Champ libelle="Quartier" value={quartier} onChangeText={setQuartier} placeholder="Almadies" maxLength={80} />
            </View>
            <View style={styles.plein}>
              <Champ libelle="Ville" value={ville} onChangeText={setVille} placeholder="Dakar" maxLength={80} />
            </View>
          </View>
          <Champ
            libelle="Tarif indicatif, à partir de (FCFA)"
            value={tarif}
            onChangeText={(t) => setTarif(t.replace(/\D/g, ''))}
            placeholder="75000"
            keyboardType="number-pad"
            maxLength={9}
          />
          <Champ
            libelle="Zones d’intervention"
            value={zones}
            onChangeText={setZones}
            placeholder="Dakar, Rufisque, Saly (séparées par des virgules)"
          />
        </ScrollView>

        <View style={[styles.action, { paddingBottom: insets.bottom + spacing.xs, borderTopColor: c.separateur, backgroundColor: c.fond }]}>
          {erreur ? (
            <Typo niveau="footnote" ton="erreur">
              {erreur}
            </Typo>
          ) : null}
          <Button label={fiche ? 'Enregistrer' : 'Créer ma fiche'} onPress={enregistrer} loading={envoi} />
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  plein: { flex: 1 },
  contenu: { paddingHorizontal: spacing.ecran, paddingBottom: spacing.xl, gap: spacing.md },
  info: { borderRadius: radius.carte, padding: spacing.md },
  bloc: { gap: spacing.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, alignItems: 'center' },
  famille: { flexShrink: 1 },
  ligne: { flexDirection: 'row', gap: spacing.sm },
  multiligne: { minHeight: 88, textAlignVertical: 'top' },
  action: { paddingHorizontal: spacing.ecran, paddingTop: spacing.sm, gap: spacing.xs, borderTopWidth: StyleSheet.hairlineWidth },
});
