import { useState } from 'react';
import { View, StyleSheet, ScrollView, Image, Pressable, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { PieceVerification, TypePiece } from '@presta/types';
import { Screen, Typo, Button, EnTete, Chargement, Etat, Icone } from '../components';
import { radius, spacing, useTheme } from '../theme';
import { useMaFiche } from '../lib/prestataire';
import { useUrlSignee } from '../lib/pieceJointe';
import {
  BUCKET_VERIFICATION,
  LIBELLES_STATUT_VERIFICATION,
  PIECES,
  ajouterPiece,
  choisirPhoto,
  dossierModifiable,
  retirerPiece,
  soumettreVerification,
  useMaVerification,
} from '../lib/verification';
import type { RootStackParamList } from '../navigation/types';
import { locale, t } from '../lib/langue';

type Props = NativeStackScreenProps<RootStackParamList, 'Verification'>;

/** Vignette d'une pièce déposée : le bucket est privé, l'image passe par une URL signée. */
export function Vignette({
  piece,
  onRetirer,
  grande,
}: {
  piece: PieceVerification;
  onRetirer?: () => void;
  grande?: boolean;
}) {
  const { c } = useTheme();
  const url = useUrlSignee(piece.chemin, BUCKET_VERIFICATION);
  return (
    <View style={[grande ? styles.grande : styles.vignette, { backgroundColor: c.surfaceAlt }]}>
      {url ? (
        <Image source={{ uri: url }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityLabel={t('Pièce déposée')} />
      ) : (
        <ActivityIndicator color={c.laitonTexte} />
      )}
      {onRetirer ? (
        <Pressable
          onPress={onRetirer}
          accessibilityRole="button"
          accessibilityLabel={t('Retirer cette pièce')}
          hitSlop={8}
          style={[styles.retirer, { backgroundColor: c.fond }]}
        >
          <Icone nom="close" taille={16} couleur={c.texte} />
        </Pressable>
      ) : null}
    </View>
  );
}

/**
 * Le dossier de vérification du prestataire. Tant que la fiche n'est pas
 * vérifiée, les clients ne la voient pas : c'est la première chose à faire
 * après l'avoir créée.
 */
export function VerificationScreen({ navigation }: Props) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { fiche } = useMaFiche();
  const { verification, pieces, recharger } = useMaVerification(fiche?.id);
  const [enCours, setEnCours] = useState<TypePiece | 'envoi' | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  if (fiche === undefined || (fiche && verification === undefined)) {
    return (
      <Screen>
        <EnTete titre={t('Vérification')} />
        <Chargement />
      </Screen>
    );
  }

  if (!fiche) {
    return (
      <Screen>
        <EnTete titre={t('Vérification')} />
        <Etat
          icone="shield-checkmark-outline"
          titre={t('Créez d’abord votre fiche')}
          explication={t('La vérification porte sur votre fiche : votre nom, votre métier, votre activité.')}
          action={{ label: t('Créer ma fiche'), onPress: () => navigation.navigate('MaFiche') }}
        />
      </Screen>
    );
  }

  const modifiable = dossierModifiable(verification);
  const statut = verification?.statut ?? 'brouillon';
  const complet = PIECES.filter((p) => p.requise).every((p) => pieces.some((x) => x.type === p.type));

  async function ajouter(type: TypePiece, source: 'appareil' | 'galerie') {
    if (!fiche) return;
    const uri = await choisirPhoto(source);
    if (!uri) return;
    setEnCours(type);
    setErreur(null);
    const probleme = await ajouterPiece(fiche.id, type, uri);
    setEnCours(null);
    if (probleme) setErreur(probleme);
    recharger();
  }

  async function retirer(piece: PieceVerification) {
    setErreur(null);
    const probleme = await retirerPiece(piece);
    if (probleme) setErreur(probleme);
    recharger();
  }

  async function soumettre() {
    setEnCours('envoi');
    setErreur(null);
    const probleme = await soumettreVerification();
    setEnCours(null);
    if (probleme) setErreur(probleme);
    recharger();
  }

  const explication = {
    brouillon:
      t('Déposez les pièces ci-dessous, puis envoyez votre dossier. Tant que votre fiche n’est pas vérifiée, les clients ne la voient pas.'),
    soumise: t('Dossier envoyé le {date}. L’équipe l’examine : vous serez prévenu dès que c’est fait.', { date: verification?.soumise_le
        ? new Date(verification.soumise_le).toLocaleDateString(locale(), { day: 'numeric', month: 'long' })
        : '' }),
    validee: t('Votre fiche est vérifiée : les clients la voient et peuvent vous réserver.'),
    refusee: t('L’équipe vous demande une correction avant de valider votre fiche.'),
  }[statut];

  return (
    <Screen padded={false}>
      <ScrollView contentContainerStyle={styles.contenu}>
        <EnTete titre={t('Vérification')} sousTitre={LIBELLES_STATUT_VERIFICATION[statut]} />

        <View style={[styles.bloc, { backgroundColor: c.surface, borderColor: statut === 'refusee' ? c.laiton : c.surface }]}>
          <Typo niveau="subheadline">{explication}</Typo>
          {statut === 'refusee' && verification?.motif_refus ? (
            <Typo niveau="body" ton="laiton">
              {verification.motif_refus}
            </Typo>
          ) : null}
          <Typo niveau="footnote" ton="tertiaire">
            {t('Vos pièces restent privées : seule l’équipe Presta Konnect peut les consulter.')}</Typo>
        </View>

        {PIECES.map((p) => {
          const deposees = pieces.filter((x) => x.type === p.type);
          const peutAjouter = modifiable && (p.multiple || deposees.length === 0);
          return (
            <View key={p.type} style={styles.section}>
              <Typo niveau="headline">
                {p.titre}
                {p.requise ? '' : t(' · facultatif')}
              </Typo>
              <Typo niveau="footnote" ton="secondaire">
                {p.aide}
              </Typo>
              {deposees.length ? (
                <View style={styles.vignettes}>
                  {deposees.map((piece) => (
                    <Vignette key={piece.id} piece={piece} onRetirer={modifiable ? () => retirer(piece) : undefined} />
                  ))}
                </View>
              ) : null}
              {peutAjouter ? (
                enCours === p.type ? (
                  <ActivityIndicator color={c.laitonTexte} style={styles.attente} />
                ) : (
                  <View style={styles.boutons}>
                    <Button
                      compact
                      variante="secondaire"
                      icone="camera-outline"
                      label={t('Photographier')}
                      disabled={enCours !== null}
                      onPress={() => ajouter(p.type, 'appareil')}
                    />
                    <Button
                      compact
                      variante="discret"
                      icone="images-outline"
                      label={t('Galerie')}
                      disabled={enCours !== null}
                      onPress={() => ajouter(p.type, 'galerie')}
                    />
                  </View>
                )
              ) : null}
            </View>
          );
        })}
      </ScrollView>

      {modifiable ? (
        <View style={[styles.action, { paddingBottom: insets.bottom + spacing.xs, borderTopColor: c.separateur, backgroundColor: c.fond }]}>
          {erreur ? (
            <Typo niveau="footnote" ton="erreur">
              {erreur}
            </Typo>
          ) : !complet ? (
            <Typo niveau="footnote" ton="secondaire">
              {t('Il manque une pièce obligatoire.')}</Typo>
          ) : null}
          <Button
            label={statut === 'refusee' ? t('Renvoyer le dossier') : t('Envoyer à l’équipe')}
            disabled={!complet || enCours !== null}
            loading={enCours === 'envoi'}
            onPress={soumettre}
          />
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  contenu: { paddingHorizontal: spacing.ecran, paddingBottom: spacing.xxl, gap: spacing.md },
  bloc: { borderRadius: radius.carte, borderWidth: 1, padding: spacing.md, gap: spacing.xs },
  section: { gap: spacing.xs, marginTop: spacing.xs },
  vignettes: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  vignette: {
    width: 96,
    height: 96,
    borderRadius: radius.champ,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  grande: {
    width: '100%',
    aspectRatio: 4 / 3,
    borderRadius: radius.carte,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  retirer: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boutons: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  attente: { alignSelf: 'flex-start', paddingVertical: spacing.sm },
  action: { paddingHorizontal: spacing.ecran, paddingTop: spacing.sm, gap: spacing.xs, borderTopWidth: StyleSheet.hairlineWidth },
});
