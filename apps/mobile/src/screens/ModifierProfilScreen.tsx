import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { ProfilPersonnel } from '@presta/schemas';
import { Screen, Typo, Button, EnTete, Champ, Chip, Chargement, PhotoProfil, Banniere, Rangee, ChoixRegion, Recadrage, RATIO_BANNIERE } from '../components';
import { radius, spacing, useTheme } from '../theme';
import { enregistrerProfil, useProfil } from '../lib/profil';
import { remplacerPhoto, retirerPhoto, type TypePhoto } from '../lib/photoProfil';
import { choisirImages, demanderChoix, recadrer, type Cadre } from '../lib/image';
import { nomRegion, useRegions } from '../lib/regions';
import type { RootStackParamList } from '../navigation/types';
import { t } from '../lib/langue';

type Props = NativeStackScreenProps<RootStackParamList, 'ModifierProfil'>;
type Saisie = Record<keyof ProfilPersonnel, string>;

const VIDE: Saisie = { prenom: '', nom: '', nom_affichage: '', bio: '', ville: '', region: '' };

/**
 * Modifier son profil personnel : identité, présentation, lieu, photo et bannière. Les photos
 * s'enregistrent tout de suite (avec l'aperçu et l'ancienne gardée en cas d'échec) ; le reste
 * attend « Enregistrer », et quitter avec des modifications en cours demande confirmation.
 */
export function ModifierProfilScreen({ navigation }: Props) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { profil, uid, recharger } = useProfil();
  const regions = useRegions();
  const [saisie, setSaisie] = useState<Saisie>(VIDE);
  const [initial, setInitial] = useState<Saisie | null>(null);
  const [erreur, setErreur] = useState<{ texte: string; champ?: keyof ProfilPersonnel } | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [photo, setPhoto] = useState<{ type: TypePhoto; etape: string } | null>(null);
  const [apercu, setApercu] = useState<Partial<Record<TypePhoto, string>>>({});
  const [feuilleRegion, setFeuilleRegion] = useState(false);
  // Photo choisie, en attente de son cadrage.
  const [aRecadrer, setARecadrer] = useState<{ type: TypePhoto; uri: string } | null>(null);
  const quitter = useRef(false);

  useEffect(() => {
    if (!profil || initial) return;
    const depart: Saisie = {
      prenom: profil.prenom ?? '',
      nom: profil.nom ?? '',
      nom_affichage: profil.nom_affichage ?? '',
      bio: profil.bio ?? '',
      ville: profil.ville ?? '',
      region: profil.region ?? '',
    };
    setSaisie(depart);
    setInitial(depart);
  }, [profil, initial]);

  const modifie = useMemo(() => !!initial && (Object.keys(VIDE) as (keyof Saisie)[]).some((k) => saisie[k] !== initial[k]), [saisie, initial]);

  // Ne pas perdre une saisie par un geste de retour.
  useEffect(
    () =>
      navigation.addListener('beforeRemove', (e) => {
        if (!modifie || quitter.current) return;
        e.preventDefault();
        Alert.alert(t('Quitter sans enregistrer ?'), t('Vos modifications seront perdues.'), [
          { text: t('Continuer la saisie'), style: 'cancel' },
          { text: t('Quitter'), style: 'destructive', onPress: () => navigation.dispatch(e.data.action) },
        ]);
      }),
    [navigation, modifie],
  );

  const annulerRecadrage = useCallback(() => setARecadrer(null), []);

  const champ = (cle: keyof Saisie) => (v: string) => {
    setSaisie((s) => ({ ...s, [cle]: v }));
    if (erreur?.champ === cle) setErreur(null);
  };

  async function enregistrer() {
    if (!uid || !initial) return;
    setEnvoi(true);
    setErreur(null);
    const probleme = await enregistrerProfil(uid, saisie, initial);
    setEnvoi(false);
    if (probleme) return setErreur({ texte: probleme.erreur, champ: probleme.champ });
    recharger();
    quitter.current = true;
    navigation.goBack();
  }

  async function changerPhoto(type: TypePhoto) {
    if (!uid || !profil) return;
    const actuelle = type === 'avatar' ? profil.avatar_url : profil.banniere_url;
    const choix = await demanderChoix(type === 'avatar' ? t('Photo de profil') : t('Bannière'), [
      { valeur: 'appareil', libelle: t('Prendre une photo') },
      { valeur: 'galerie', libelle: t('Choisir dans la galerie') },
      ...(actuelle ? [{ valeur: 'retirer' as const, libelle: t('Retirer la photo') }] : []),
    ]);
    if (!choix) return;
    setErreur(null);
    if (choix === 'retirer') {
      setPhoto({ type, etape: t('Retrait…') });
      const probleme = await retirerPhoto(uid, type, actuelle);
      setPhoto(null);
      if (probleme) return setErreur({ texte: probleme });
      setApercu((a) => ({ ...a, [type]: undefined }));
      return recharger();
    }
    // La permission est demandée ici, au moment du geste ; un refus laisse le profil utilisable.
    const [uri] = await choisirImages(choix, 1);
    if (uri) setARecadrer({ type, uri });
  }

  async function envoyerRecadree(cadre: Cadre) {
    if (!uid || !profil || !aRecadrer) return;
    const { type, uri: source } = aRecadrer;
    setARecadrer(null);
    setPhoto({ type, etape: t('Préparation…') });
    const uri = await recadrer(source, cadre).catch(() => null);
    if (!uri) {
      setPhoto(null);
      return setErreur({ texte: t('Cette photo n’a pas pu être lue. Essayez-en une autre.') });
    }
    setApercu((a) => ({ ...a, [type]: uri }));
    const actuelle = type === 'avatar' ? profil.avatar_url : profil.banniere_url;
    const libelles = { preparation: t('Préparation…'), envoi: t('Envoi…'), enregistrement: t('Enregistrement…') };
    const resultat = await remplacerPhoto(uid, type, uri, actuelle, (e) => setPhoto({ type, etape: libelles[e] }));
    setPhoto(null);
    if ('erreur' in resultat) {
      // L'ancienne image reste en place.
      setApercu((a) => ({ ...a, [type]: undefined }));
      return setErreur({ texte: resultat.erreur });
    }
    recharger();
  }

  if (!profil || !initial) {
    return (
      <Screen>
        <EnTete titre={t('Modifier mon profil')} />
        <Chargement />
      </Screen>
    );
  }

  const nom = [saisie.prenom, saisie.nom].filter(Boolean).join(' ') || profil.nom_complet || '';
  const avatar = apercu.avatar ?? profil.avatar_url;
  const banniere = apercu.banniere ?? profil.banniere_url;

  return (
    <Screen padded={false}>
      <KeyboardAvoidingView style={styles.plein} behavior="padding" keyboardVerticalOffset={Platform.OS === 'android' ? insets.top : 0}>
        <ScrollView contentContainerStyle={styles.contenu} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
          <EnTete titre={t('Modifier mon profil')} />
          <Recadrage
            uri={aRecadrer?.uri ?? null}
            ratio={aRecadrer?.type === 'banniere' ? RATIO_BANNIERE : 1}
            rond={aRecadrer?.type === 'avatar'}
            titre={aRecadrer?.type === 'banniere' ? t('Cadrer la bannière') : t('Cadrer la photo de profil')}
            onValider={envoyerRecadree}
            onAnnuler={annulerRecadrage}
          />

          <View style={[styles.photos, { backgroundColor: c.surface }]}>
            <Banniere url={banniere} />
            <View style={styles.avatar}>
              <PhotoProfil url={avatar} nom={nom} taille={84} bordure />
            </View>
            {photo ? (
              <View style={styles.progression} accessibilityLiveRegion="polite">
                <ActivityIndicator color={c.lien} />
                <Typo niveau="footnote" ton="secondaire">
                  {photo.etape}
                </Typo>
              </View>
            ) : null}
            <View style={styles.boutonsPhotos}>
              <Chip libelle={t('Photo de profil')} onPress={() => changerPhoto('avatar')} desactive={!!photo} />
              <Chip libelle={t('Bannière')} onPress={() => changerPhoto('banniere')} desactive={!!photo} />
            </View>
          </View>

          <Champ libelle={t('Prénom')} value={saisie.prenom} onChangeText={champ('prenom')} maxLength={60} autoComplete="given-name" textContentType="givenName" erreur={erreur?.champ === 'prenom' ? erreur.texte : undefined} />
          <Champ libelle={t('Nom')} value={saisie.nom} onChangeText={champ('nom')} maxLength={60} autoComplete="family-name" textContentType="familyName" erreur={erreur?.champ === 'nom' ? erreur.texte : undefined} />
          <Champ
            libelle={t('Nom d’affichage')}
            value={saisie.nom_affichage}
            onChangeText={champ('nom_affichage')}
            maxLength={40}
            aide={t('Facultatif. Le nom court sous lequel vous apparaissez sur votre profil.')}
            erreur={erreur?.champ === 'nom_affichage' ? erreur.texte : undefined}
          />
          <Champ
            libelle={t('Présentation')}
            value={saisie.bio}
            onChangeText={champ('bio')}
            maxLength={500}
            multiline
            aide={t('{n} / 500 caractères', { n: saisie.bio.length })}
            erreur={erreur?.champ === 'bio' ? erreur.texte : undefined}
          />
          <Champ libelle={t('Ville')} value={saisie.ville} onChangeText={champ('ville')} maxLength={80} autoComplete="address-line2" erreur={erreur?.champ === 'ville' ? erreur.texte : undefined} />
          <Rangee titre={t('Région')} valeur={saisie.region ? nomRegion(regions, saisie.region) : t('Non précisée')} onPress={() => setFeuilleRegion(true)} />
          <ChoixRegion
            visible={feuilleRegion}
            regions={regions}
            region={saisie.region || null}
            onChoisir={(code) => champ('region')(code ?? '')}
            onFermer={() => setFeuilleRegion(false)}
          />

          {erreur && !erreur.champ ? (
            <Typo niveau="footnote" ton="erreur" accessibilityRole="alert">
              {erreur.texte}
            </Typo>
          ) : null}
          <View style={styles.actions}>
            <Button label={t('Enregistrer')} loading={envoi} disabled={!modifie || !!photo} onPress={enregistrer} />
            <Button variante="secondaire" label={t('Annuler')} onPress={() => navigation.goBack()} />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  plein: { flex: 1 },
  contenu: { paddingHorizontal: spacing.ecran, paddingBottom: spacing.xxl, gap: spacing.md },
  photos: { borderRadius: radius.carte, overflow: 'hidden', paddingBottom: spacing.md, gap: spacing.sm },
  avatar: { marginTop: -42, paddingHorizontal: spacing.md },
  progression: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.md },
  boutonsPhotos: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, paddingHorizontal: spacing.md },
  actions: { gap: spacing.xs, marginTop: spacing.xs },
});
