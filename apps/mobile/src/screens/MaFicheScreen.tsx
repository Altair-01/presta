import { useEffect, useMemo, useState } from 'react';
import { View, Image, Pressable, StyleSheet, ScrollView, KeyboardAvoidingView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { fichePrestataire } from '@presta/schemas';
import { Screen, Typo, Button, EnTete, Champ, Chip, Chargement, BadgeVerifie, Icone } from '../components';
import { radius, spacing, useTheme } from '../theme';
import { supabase } from '../lib/supabase';
import { useMaFiche } from '../lib/prestataire';
import { useCatalogue, sansAccent } from '../lib/catalogue';
import { useRegions } from '../lib/regions';
import { choisirPhoto, envoyerPhoto, supprimerPhoto, PHOTOS_MAX } from '../lib/photos';
import type { RootStackParamList } from '../navigation/types';
import { useHauteurClavier } from '../lib/clavier';
import { t } from '../lib/langue';

type Props = NativeStackScreenProps<RootStackParamList, 'MaFiche'>;

/** Création et édition de la fiche publique. Le badge vérifié est en lecture seule. */
export function MaFicheScreen({ navigation }: Props) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const clavier = useHauteurClavier();
  const { fiche, uid } = useMaFiche();
  const { familles } = useCatalogue();
  const regions = useRegions();

  const [nom, setNom] = useState('');
  const [metierId, setMetierId] = useState<string | null>(null);
  const [recherche, setRecherche] = useState('');
  const [description, setDescription] = useState('');
  const [quartier, setQuartier] = useState('');
  const [ville, setVille] = useState(t('Dakar'));
  const [region, setRegion] = useState('dakar');
  const [tarif, setTarif] = useState('');
  const [zones, setZones] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [photoEnCours, setPhotoEnCours] = useState(false);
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
    setPhotos(fiche.photos);
  }, [fiche]);

  const metiers = useMemo(
    () => (familles ?? []).flatMap((f) => f.metiers.map((m) => ({ ...m, famille: f.label }))),
    [familles],
  );
  const metierChoisi = metiers.find((m) => m.id === metierId);
  const terme = sansAccent(recherche.trim());
  const suggestions = terme.length >= 2 ? metiers.filter((m) => sansAccent(m.label).includes(terme)).slice(0, 8) : [];

  async function ajouterPhoto() {
    if (!uid || photos.length >= PHOTOS_MAX) return;
    const choix = await choisirPhoto();
    if (!choix) return;

    setPhotoEnCours(true);
    setErreur(null);
    const { photo, erreur: probleme } = await envoyerPhoto(choix, uid);
    setPhotoEnCours(false);
    if (probleme || !photo) return setErreur(probleme ?? t('Envoi impossible.'));
    setPhotos((actuelles) => [...actuelles, photo.url]);
  }

  function retirerPhoto(url: string) {
    // La fiche fait foi : on retire d'abord de la liste, on efface ensuite.
    setPhotos((actuelles) => actuelles.filter((p) => p !== url));
    supprimerPhoto(url);
  }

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
      photos,
    });
    if (!saisie.success) return setErreur(t(saisie.error.issues[0].message));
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

    if (error) return setErreur(t('Fiche non enregistrée. Vérifiez votre connexion, puis réessayez.'));
    navigation.goBack();
  }

  if (fiche === undefined) {
    return (
      <Screen>
        <EnTete titre={t('Ma fiche')} />
        <Chargement />
      </Screen>
    );
  }

  return (
    <Screen padded={false}>
      <KeyboardAvoidingView style={styles.plein}>
        <ScrollView contentContainerStyle={styles.contenu} keyboardShouldPersistTaps="handled">
          <EnTete
            titre={fiche ? t('Ma fiche') : t('Créer ma fiche')}
            sousTitre={t('Ce que les clients voient avant de vous réserver.')}
          />

          {fiche?.verifie ? (
            <>
              <BadgeVerifie taille="bandeau" depuis={fiche.verifie_at} />
              <Typo niveau="footnote" ton="secondaire">
                {t('Changer votre nom d’entreprise, votre métier ou votre région remet la fiche en vérification : le badge garantit ce que l’équipe a contrôlé.')}</Typo>
            </>
          ) : fiche ? (
            <View style={[styles.info, { backgroundColor: c.surface }]}>
              <Typo niveau="subheadline" ton="secondaire">
                {t('Votre fiche sera publiée dès que l’équipe aura vérifié votre dossier : pièce d’identité et photo de vous.')}</Typo>
              <Button
                compact
                variante="secondaire"
                icone="shield-checkmark-outline"
                label={t('Mon dossier de vérification')}
                onPress={() => navigation.navigate('Verification')}
              />
            </View>
          ) : null}

          <Champ libelle={t('Nom d’entreprise')} value={nom} onChangeText={setNom} placeholder={t('Atelier Ndaari')} maxLength={120} />

          <View style={styles.bloc}>
            <Typo niveau="footnote" ton="secondaire">
              {t('Métier')}</Typo>
            {metierChoisi ? (
              <View style={styles.chips}>
                <Chip libelle={metierChoisi.label} actif onPress={() => setMetierId(null)} />
                <Typo niveau="footnote" ton="tertiaire" style={styles.famille}>
                  {t('{famille} · touchez pour changer', { famille: metierChoisi.famille })}
                </Typo>
              </View>
            ) : (
              <>
                <Champ icone="search" value={recherche} onChangeText={setRecherche} placeholder={t('Chercher votre métier')} autoCorrect={false} />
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
              {t('Photos ({n} / {max})', { n: photos.length, max: PHOTOS_MAX })}
            </Typo>
            <Typo niveau="caption1" ton="tertiaire">
              {t('La première photo est celle que les clients voient dans les résultats.')}</Typo>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.photos}>
              {photos.map((url) => (
                <View key={url} style={styles.vignette}>
                  <Image source={{ uri: url }} style={styles.image} resizeMode="cover" />
                  <Pressable
                    onPress={() => retirerPhoto(url)}
                    accessibilityRole="button"
                    accessibilityLabel={t('Retirer cette photo')}
                    hitSlop={8}
                    style={[styles.retirer, { backgroundColor: c.fond }]}
                  >
                    <Icone nom="close" taille={16} couleur={c.texte} />
                  </Pressable>
                </View>
              ))}
              {photos.length < PHOTOS_MAX ? (
                <Pressable
                  onPress={ajouterPhoto}
                  disabled={photoEnCours}
                  accessibilityRole="button"
                  accessibilityLabel={t('Ajouter une photo')}
                  style={({ pressed }) => [
                    styles.ajout,
                    { borderColor: c.bordure, backgroundColor: pressed ? c.surfaceAlt : c.surface },
                  ]}
                >
                  <Icone nom={photoEnCours ? 'cloud-upload-outline' : 'add'} taille={24} couleur={c.laitonTexte} />
                  <Typo niveau="caption1" ton="secondaire">
                    {photoEnCours ? t('Envoi…') : t('Ajouter')}
                  </Typo>
                </Pressable>
              ) : null}
            </ScrollView>
          </View>

          <View style={styles.bloc}>
            <Typo niveau="footnote" ton="secondaire">
              {t('Région')}</Typo>
            <View style={styles.chips}>
              {(regions ?? []).map((r) => (
                <Chip key={r.code} libelle={r.nom} actif={r.code === region} onPress={() => setRegion(r.code)} />
              ))}
            </View>
          </View>

          <Champ
            libelle={t('Présentation')}
            value={description}
            onChangeText={setDescription}
            placeholder={t('Vos réalisations, votre style, ce qui est inclus')}
            multiline
            maxLength={2000}
            style={styles.multiligne}
          />
          <View style={styles.ligne}>
            <View style={styles.plein}>
              <Champ libelle={t('Quartier')} value={quartier} onChangeText={setQuartier} placeholder={t('Almadies')} maxLength={80} />
            </View>
            <View style={styles.plein}>
              <Champ libelle={t('Ville')} value={ville} onChangeText={setVille} placeholder={t('Dakar')} maxLength={80} />
            </View>
          </View>
          <Champ
            libelle={t('Tarif indicatif, à partir de (FCFA)')}
            value={tarif}
            onChangeText={(t) => setTarif(t.replace(/\D/g, ''))}
            placeholder="75000"
            keyboardType="number-pad"
            maxLength={9}
          />
          <Champ
            libelle={t('Zones d’intervention')}
            value={zones}
            onChangeText={setZones}
            placeholder={t('Dakar, Rufisque, Saly (séparées par des virgules)')}
          />
        </ScrollView>

        <View style={[styles.action, { paddingBottom: (clavier || insets.bottom) + spacing.xs, borderTopColor: c.separateur, backgroundColor: c.fond }]}>
          {erreur ? (
            <Typo niveau="footnote" ton="erreur">
              {erreur}
            </Typo>
          ) : null}
          <Button label={fiche ? t('Enregistrer') : t('Créer ma fiche')} onPress={enregistrer} loading={envoi} />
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
  photos: { gap: spacing.xs, paddingVertical: spacing.xxs },
  vignette: { width: 108, height: 81, borderRadius: radius.champ, overflow: 'hidden' },
  image: { width: '100%', height: '100%' },
  retirer: {
    position: 'absolute', top: 4, right: 4,
    width: 24, height: 24, borderRadius: 12,
    alignItems: 'center', justifyContent: 'center', opacity: 0.9,
  },
  ajout: {
    width: 108, height: 81, borderRadius: radius.champ, borderWidth: 1, borderStyle: 'dashed',
    alignItems: 'center', justifyContent: 'center', gap: 2,
  },
  action: { paddingHorizontal: spacing.ecran, paddingTop: spacing.sm, gap: spacing.xs, borderTopWidth: StyleSheet.hairlineWidth },
});
