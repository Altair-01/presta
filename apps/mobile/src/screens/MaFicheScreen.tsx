import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, View, Pressable, StyleSheet, ScrollView, KeyboardAvoidingView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { fichePrestataire } from '@presta/schemas';
import { Screen, Typo, Button, EnTete, Champ, Chip, Chargement, EtatEchec, BadgeVerifie, Icone, PhotoEntiere, Visionneuse } from '../components';
import { radius, spacing, useTheme } from '../theme';
import { supabase } from '../lib/supabase';
import { useMaFiche } from '../lib/prestataire';
import { useCatalogue, sansAccent } from '../lib/catalogue';
import { useRegions } from '../lib/regions';
import { envoyerPhoto, supprimerPhotos, PHOTOS_MAX } from '../lib/photos';
import { choisirImages, demanderSourceImage } from '../lib/image';
import type { RootStackParamList } from '../navigation/types';
import { useMargeClavier } from '../lib/clavier';
import { memeSaisie, useConfirmerAbandon } from '../lib/abandon';
import { t } from '../lib/langue';

type Props = NativeStackScreenProps<RootStackParamList, 'MaFiche'>;

/** Hauteur des photos de la fiche en édition ; leur largeur suit leurs proportions. */
const HAUTEUR_VIGNETTE = 96;

/** Création et édition de la fiche publique. Le badge vérifié est en lecture seule. */
export function MaFicheScreen({ navigation }: Props) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const margeClavier = useMargeClavier(insets.bottom);
  const { fiche, uid, erreur: erreurFiche, recharger: rechargerFiche } = useMaFiche();
  const { familles } = useCatalogue();
  const regions = useRegions();

  const [nom, setNom] = useState('');
  const [metierId, setMetierId] = useState<string | null>(null);
  const [metierLibre, setMetierLibre] = useState('');
  const [recherche, setRecherche] = useState('');
  const [description, setDescription] = useState('');
  const [quartier, setQuartier] = useState('');
  const [ville, setVille] = useState(t('Dakar'));
  const [region, setRegion] = useState('dakar');
  const [tarif, setTarif] = useState('');
  const [zones, setZones] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [envoiPhotos, setEnvoiPhotos] = useState<{ fait: number; total: number } | null>(null);
  const [vue, setVue] = useState<number | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  // Ménage du stockage. Une photo déjà publiée n'est effacée qu'une fois la
  // fiche enregistrée sans elle : jusque-là, la fiche en ligne la montre
  // encore. Une photo envoyée puis retirée avant l'enregistrement n'a jamais
  // été publiée : on l'efface aussitôt. Rien ne s'efface en quittant l'écran.
  const enLigne = useRef<string[]>([]);
  // La fiche dont les champs ont été remplis : avant, rien n'est « modifié ».
  const [remplie, setRemplie] = useState<typeof fiche>(undefined);

  useEffect(() => {
    if (!fiche) return;
    enLigne.current = fiche.photos;
    setNom(fiche.nom_entreprise);
    setMetierId(fiche.category_id);
    setMetierLibre(fiche.metier_libre ?? '');
    setDescription(fiche.description ?? '');
    setQuartier(fiche.quartier ?? '');
    setRegion(fiche.region);
    setVille(fiche.ville ?? '');
    setTarif(fiche.a_partir_de_fcfa === null ? '' : String(fiche.a_partir_de_fcfa));
    setZones(fiche.zones_intervention.join(', '));
    setPhotos(fiche.photos);
    setRemplie(fiche);
  }, [fiche]);

  // Point de départ de la saisie : la fiche lue, ou les valeurs d'une fiche nouvelle.
  const depart = useMemo(() => ({
    nom: fiche?.nom_entreprise ?? '',
    metierId: fiche?.category_id ?? null,
    metierLibre: fiche?.metier_libre ?? '',
    description: fiche?.description ?? '',
    quartier: fiche?.quartier ?? '',
    ville: fiche ? fiche.ville ?? '' : t('Dakar'),
    region: fiche?.region ?? 'dakar',
    tarif: fiche?.a_partir_de_fcfa == null ? '' : String(fiche.a_partir_de_fcfa),
    zones: fiche?.zones_intervention.join(', ') ?? '',
    photos: fiche?.photos ?? [],
  }), [fiche]);
  const modifie = fiche !== undefined && (fiche === null || remplie === fiche) && !memeSaisie(
    { nom, metierId, metierLibre, description, quartier, ville, region, tarif, zones, photos },
    depart,
  );
  const sortir = useConfirmerAbandon(modifie);

  const metiers = useMemo(
    () => (familles ?? []).flatMap((f) => f.metiers.map((m) => ({ ...m, famille: f.label }))),
    [familles],
  );
  const metierChoisi = metiers.find((m) => m.id === metierId);
  // « Autre métier » (une par famille) : le prestataire nomme lui-même son métier.
  const estAutre = (m?: { slug?: string | null }) => !!m?.slug?.startsWith('autre-');
  const libelleMetier = (m: { label: string; famille: string; slug?: string | null }) =>
    estAutre(m) ? t('Autre métier · {famille}', { famille: m.famille }) : m.label;
  const terme = sansAccent(recherche.trim());
  const trouves = terme.length >= 2 ? metiers.filter((m) => sansAccent(libelleMetier(m)).includes(terme)).slice(0, 8) : [];
  // Rien dans le catalogue : on propose « Autre métier » dans chaque famille, à nommer ensuite.
  const suggestions = terme.length >= 2 && !trouves.length ? metiers.filter((m) => estAutre(m)) : trouves;

  // Plusieurs photos d'un coup depuis la galerie, envoyées l'une après l'autre.
  async function ajouterPhotos() {
    const restant = PHOTOS_MAX - photos.length;
    if (!uid || restant <= 0 || envoiPhotos) return;
    const source = await demanderSourceImage(t('Ajouter des photos'));
    if (!source) return;
    const choisies = await choisirImages(source, restant);
    if (!choisies.length) return;

    setErreur(null);
    for (const [i, uri] of choisies.entries()) {
      setEnvoiPhotos({ fait: i, total: choisies.length });
      const resultat = await envoyerPhoto(uri, uid);
      if ('erreur' in resultat) {
        setErreur(resultat.erreur);
        break;
      }
      setPhotos((actuelles) => [...actuelles, resultat.url]);
    }
    setEnvoiPhotos(null);
  }

  function retirerPhoto(url: string) {
    setPhotos((actuelles) => actuelles.filter((p) => p !== url));
    if (!enLigne.current.includes(url)) void supprimerPhotos([url]);
  }

  function mettreEnCouverture(url: string) {
    setPhotos((actuelles) => [url, ...actuelles.filter((p) => p !== url)]);
  }

  async function enregistrer() {
    const saisie = fichePrestataire.safeParse({
      nom_entreprise: nom,
      category_id: metierId ?? '',
      metier_libre: estAutre(metierChoisi) ? metierLibre : undefined,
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
      metier_libre: saisie.data.metier_libre ?? null,
    };
    if (estAutre(metierChoisi) && !saisie.data.metier_libre) return setErreur(t('Nommez votre métier'));
    const { error } = fiche
      ? await supabase.from('prestataires').update(valeurs).eq('id', fiche.id)
      : await supabase.from('prestataires').insert({ ...valeurs, profil_id: uid });
    setEnvoi(false);

    if (error) return setErreur(t('Fiche non enregistrée. Vérifiez votre connexion, puis réessayez.'));
    const retirees = enLigne.current.filter((url) => !saisie.data.photos.includes(url));
    enLigne.current = saisie.data.photos;
    void supprimerPhotos(retirees);
    sortir();
  }

  if (fiche === undefined) {
    return (
      <Screen>
        <EnTete titre={t('Ma fiche')} />
        {erreurFiche ? <EtatEchec onReessayer={rechargerFiche} /> : <Chargement />}
      </Screen>
    );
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
                <Chip libelle={libelleMetier(metierChoisi)} actif onPress={() => setMetierId(null)} />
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
                      libelle={libelleMetier(m)}
                      onPress={() => {
                        setMetierId(m.id);
                        setRecherche('');
                      }}
                    />
                  ))}
                </View>
              </>
            )}
            {estAutre(metierChoisi) ? (
              <Champ
                libelle={t('Votre métier')}
                value={metierLibre}
                onChangeText={setMetierLibre}
                placeholder={t('Designeur de chaussures')}
                maxLength={60}
                aide={t('Il apparaît sur votre fiche et dans la recherche. L’équipe le vérifie avec votre dossier.')}
              />
            ) : !metierChoisi ? (
              <Typo niveau="footnote" ton="tertiaire">
                {t('Votre métier n’y est pas ? Tapez-le : « Autre métier » vous sera proposé dans chaque famille.')}</Typo>
            ) : null}
          </View>

          <View style={styles.bloc}>
            <Typo niveau="footnote" ton="secondaire">
              {t('Photos ({n} / {max})', { n: photos.length, max: PHOTOS_MAX })}
            </Typo>
            <Typo niveau="caption1" ton="tertiaire">
              {t('La photo de couverture apparaît dans les résultats de recherche. L’étoile en met une autre en couverture.')}</Typo>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.photos}>
              {photos.map((url, i) => (
                <View key={url}>
                  <PhotoEntiere
                    uri={url}
                    hauteur={HAUTEUR_VIGNETTE}
                    largeurMin={80}
                    onPress={() => setVue(i)}
                    libelle={i === 0 ? t('Photo de couverture, voir en grand') : t('Photo {n}, voir en grand', { n: i + 1 })}
                  />
                  <Pressable
                    onPress={() => retirerPhoto(url)}
                    accessibilityRole="button"
                    accessibilityLabel={t('Retirer cette photo')}
                    hitSlop={10}
                    style={[styles.pastille, styles.retirer, { backgroundColor: c.fond }]}
                  >
                    <Icone nom="close" taille={16} couleur={c.texte} />
                  </Pressable>
                  {i === 0 ? (
                    <View style={[styles.pastille, styles.couverture, { backgroundColor: c.fond }]} accessibilityElementsHidden>
                      <Icone nom="star" taille={14} couleur={c.texte} />
                    </View>
                  ) : (
                    <Pressable
                      onPress={() => mettreEnCouverture(url)}
                      accessibilityRole="button"
                      accessibilityLabel={t('Mettre en couverture')}
                      hitSlop={10}
                      style={[styles.pastille, styles.couverture, { backgroundColor: c.fond }]}
                    >
                      <Icone nom="star-outline" taille={14} couleur={c.texte} />
                    </Pressable>
                  )}
                </View>
              ))}
              {photos.length < PHOTOS_MAX ? (
                <Pressable
                  onPress={ajouterPhotos}
                  disabled={!!envoiPhotos}
                  accessibilityRole="button"
                  accessibilityLabel={t('Ajouter des photos')}
                  style={({ pressed }) => [
                    styles.ajout,
                    { borderColor: c.bordure, backgroundColor: pressed ? c.surfaceAlt : c.surface },
                  ]}
                >
                  <Icone nom={envoiPhotos ? 'cloud-upload-outline' : 'add'} taille={24} couleur={c.laitonTexte} />
                  <Typo niveau="caption1" ton="secondaire" chiffres>
                    {envoiPhotos
                      ? envoiPhotos.total > 1
                        ? t('Envoi {n} / {total}…', { n: envoiPhotos.fait + 1, total: envoiPhotos.total })
                        : t('Envoi…')
                      : t('Ajouter')}
                  </Typo>
                </Pressable>
              ) : null}
            </ScrollView>
            <Visionneuse photos={photos} index={vue} onFermer={() => setVue(null)} />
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

        <View style={[styles.action, { paddingBottom: margeClavier + spacing.xs, borderTopColor: c.separateur, backgroundColor: c.fond }]}>
          {erreur ? (
            <Typo niveau="footnote" ton="erreur" accessibilityLiveRegion="polite">
              {erreur}
            </Typo>
          ) : modifie ? (
            <Typo niveau="footnote" ton="secondaire">
              {t('Modifications non enregistrées.')}</Typo>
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
  photos: { gap: spacing.xs, paddingVertical: spacing.xxs, alignItems: 'flex-start' },
  pastille: {
    position: 'absolute',
    width: 24, height: 24, borderRadius: 12,
    alignItems: 'center', justifyContent: 'center', opacity: 0.9,
  },
  retirer: { top: 4, right: 4 },
  couverture: { bottom: 4, left: 4 },
  ajout: {
    width: HAUTEUR_VIGNETTE, height: HAUTEUR_VIGNETTE, borderRadius: radius.champ, borderWidth: 1, borderStyle: 'dashed',
    alignItems: 'center', justifyContent: 'center', gap: 2,
  },
  action: { paddingHorizontal: spacing.ecran, paddingTop: spacing.sm, gap: spacing.xs, borderTopWidth: StyleSheet.hairlineWidth },
});
