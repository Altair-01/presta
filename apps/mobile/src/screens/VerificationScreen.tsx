import { useState, type ReactNode } from 'react';
import { View, StyleSheet, ScrollView, Pressable, ActivityIndicator } from 'react-native';
import { useMiseEnPage } from '../lib/miseEnPage';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { PieceVerification, TypePiece } from '@presta/types';
import { Screen, Typo, Button, EnTete, Chargement, Etat, EtatEchec, Icone, PhotoEntiere, Visionneuse, Champ, Chip } from '../components';
import { radius, spacing, useTheme } from '../theme';
import { useMaFiche } from '../lib/prestataire';
import { useUrlSignee } from '../lib/pieceJointe';
import { choisirImages, type SourceImage } from '../lib/image';
import { choisirPdf, estPdf, ouvrirDocument } from '../lib/document';
import {
  BUCKET_VERIFICATION,
  LIBELLES_STATUT_VERIFICATION,
  PIECES,
  PIECES_MAX,
  TAILLE_MAX_PIECE,
  ajouterPiece,
  consulterPiece,
  dossierModifiable,
  retirerPiece,
  soumettreVerification,
  useMonEntreprise,
  NATURES_PIECE,
  declarerEntreprise,
  useMaVerification,
} from '../lib/verification';
import type { RootStackParamList } from '../navigation/types';
import { locale, t } from '../lib/langue';

type Props = NativeStackScreenProps<RootStackParamList, 'Verification'>;

/**
 * Une pièce déposée, montrée entière : le bucket est privé, le fichier passe
 * par une URL signée. Une photo s'ouvre en grand (on y vérifie qu'elle est
 * lisible), un PDF dans le navigateur intégré. `grande` : pour l'examen.
 * `examen` : l'équipe ouvre la pièce à la demande, et chaque consultation est
 * inscrite au journal (`consulterPiece`) ; le prestataire voit les siennes
 * aussitôt.
 */
export function Vignette({
  piece,
  onRetirer,
  grande,
  examen,
}: {
  piece: PieceVerification;
  onRetirer?: () => void;
  grande?: boolean;
  examen?: boolean;
}) {
  const { c } = useTheme();
  const { largeurContenu } = useMiseEnPage();
  const urlProprietaire = useUrlSignee(examen ? null : piece.chemin, BUCKET_VERIFICATION);
  const [urlExamen, setUrlExamen] = useState<string | null>(null);
  const [ouverture, setOuverture] = useState<'attente' | 'echec' | null>(null);
  const url = examen ? urlExamen : urlProprietaire;
  const [enGrand, setEnGrand] = useState(false);

  async function ouvrir() {
    setOuverture('attente');
    const lien = await consulterPiece(piece);
    if (!lien) return setOuverture('echec');
    setOuverture(null);
    // Un PDF s'ouvre aussitôt ; le rouvrir plus tard est une nouvelle consultation.
    if (estPdf(piece.chemin)) ouvrirDocument(lien);
    else setUrlExamen(lien);
  }

  let contenu: ReactNode;
  if (examen && !url) {
    contenu = (
      <View style={[styles.documentGrand, { backgroundColor: c.surfaceAlt, flexDirection: 'column', alignItems: 'flex-start' }]}>
        <Button label={t('Afficher (consultation tracée)')} variante="secondaire" compact loading={ouverture === 'attente'} onPress={ouvrir} />
        {ouverture === 'echec' ? (
          <Typo niveau="footnote" ton="erreur">
            {t('Pièce inaccessible.')}
          </Typo>
        ) : null}
      </View>
    );
  } else if (!url) {
    contenu = (
      <View style={[grande ? styles.grande : styles.vignette, { backgroundColor: c.surfaceAlt }]}>
        <ActivityIndicator color={c.laitonTexte} />
      </View>
    );
  } else if (estPdf(piece.chemin)) {
    contenu = (
      <Pressable
        onPress={() => ouvrirDocument(url)}
        accessibilityRole="button"
        accessibilityLabel={t('Ouvrir le document PDF')}
        style={({ pressed }) => [grande ? styles.documentGrand : styles.vignette, { backgroundColor: pressed ? c.surfaceHaute : c.surfaceAlt }]}
      >
        <Icone nom="document-text-outline" taille={28} couleur={c.laitonTexte} />
        <Typo niveau="caption1" ton="secondaire">
          {grande ? t('Document PDF · toucher pour ouvrir') : 'PDF'}
        </Typo>
      </Pressable>
    );
  } else {
    contenu = (
      <>
        <PhotoEntiere
          uri={url}
          {...(grande ? { largeurMax: largeurContenu(), hauteurMax: 480 } : { largeurMax: 128, hauteurMax: 96 })}
          onPress={() => setEnGrand(true)}
          libelle={t('Pièce déposée, voir en grand')}
        />
        <Visionneuse photos={[url]} index={enGrand ? 0 : null} onFermer={() => setEnGrand(false)} />
      </>
    );
  }

  return (
    <View>
      {contenu}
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
  const { fiche, erreur: erreurFiche, recharger: rechargerFiche } = useMaFiche();
  const { verification, pieces, echec, recharger } = useMaVerification(fiche?.id);
  const [enCours, setEnCours] = useState<TypePiece | 'envoi' | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  // Nature de la pièce d'identité : celle du dernier envoi, tant qu'on n'en choisit pas une autre.
  const [natureChoisie, setNature] = useState<string | null>(null);

  // Fiche illisible (hors ligne) : on le dit, plutôt qu'un chargement sans fin.
  if (echec || (erreurFiche && fiche === undefined)) {
    return (
      <Screen>
        <EnTete titre={t('Vérification')} />
        <EtatEchec onReessayer={() => { rechargerFiche(); void recharger(); }} />
      </Screen>
    );
  }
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

  // Le badge fait foi, comme dans le Profil : une fiche vérifiée n'a plus de dossier à envoyer,
  // même si l'équipe l'a validée sans dossier en base.
  const modifiable = !fiche.verifie && dossierModifiable(verification);
  const statut = fiche.verifie ? 'validee' : verification?.statut === 'validee' ? 'brouillon' : verification?.statut ?? 'brouillon';
  const nature = natureChoisie ?? (verification as { identite_piece?: string | null } | null)?.identite_piece ?? '';
  const complet = PIECES.filter((p) => p.requise).every((p) => pieces.some((x) => x.type === p.type)) && !!nature;
  // Ce qu'il faut rassembler, avant les blocs de dépôt : la nature de la pièce, puis chaque pièce.
  const aRassembler = [
    { cle: 'nature', titre: t('Nature de la pièce d’identité'), requise: true, fait: !!nature },
    ...PIECES.map((p) => ({ cle: p.type, titre: p.titre, requise: p.requise, fait: pieces.some((x) => x.type === p.type) })),
  ];
  const requisesFaites = aRassembler.filter((x) => x.requise && x.fait).length;
  const requises = aRassembler.filter((x) => x.requise).length;

  // Plusieurs réalisations d'un coup ; une seule photo ou un seul PDF ailleurs.
  async function ajouter(type: TypePiece, source: SourceImage | 'pdf', multiple?: boolean) {
    if (!fiche) return;
    const place = PIECES_MAX - pieces.length;
    if (place <= 0) return setErreur(t('Dossier complet : retirez une pièce avant d’en ajouter.'));

    let fichiers: Parameters<typeof ajouterPiece>[2][];
    if (source === 'pdf') {
      const choisi = await choisirPdf(TAILLE_MAX_PIECE);
      if (!choisi) return;
      if ('erreur' in choisi) return setErreur(choisi.erreur);
      fichiers = [choisi];
    } else {
      const uris = await choisirImages(source, multiple ? Math.min(10, place) : 1);
      fichiers = uris.map((uri) => ({ uri }));
    }
    if (!fichiers.length) return;

    setEnCours(type);
    setErreur(null);
    for (const fichier of fichiers) {
      const probleme = await ajouterPiece(fiche.id, type, fichier);
      if (probleme) {
        setErreur(probleme);
        break;
      }
    }
    setEnCours(null);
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
    const probleme = await soumettreVerification(nature);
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
            {t('Vos pièces restent privées : seule l’équipe Presta Konnect peut les consulter. Elles sont effacées dès que l’équipe a validé votre dossier, au plus tard 30 jours après leur dépôt ; il ne reste que la mention de la vérification. Si une correction vous est demandée, rien n’est supprimé : complétez seulement ce qui manque.')}</Typo>
        </View>

        {modifiable ? (
          <View style={[styles.bloc, { backgroundColor: c.surface, borderColor: c.surface }]}>
            <Typo niveau="headline">{t('À rassembler')}</Typo>
            <Typo niveau="footnote" ton="secondaire" chiffres>
              {t('{n} sur {total} éléments obligatoires', { n: requisesFaites, total: requises })}</Typo>
            {aRassembler.map((x) => (
              <View key={x.cle} style={styles.ligneRecap} accessible accessibilityLabel={[x.titre, x.requise ? t('obligatoire') : t('facultatif'), x.fait ? t('Fait') : t('À faire')].join(', ')}>
                <Icone nom={x.fait ? 'checkmark-circle' : x.requise ? 'ellipse-outline' : 'remove-circle-outline'} taille={20} couleur={x.fait ? c.succes : x.requise ? c.accent : c.texteSecondaire} />
                <Typo niveau="subheadline" style={styles.plein}>{x.titre}</Typo>
                <Typo niveau="footnote" ton={x.fait ? 'succes' : 'secondaire'}>
                  {x.fait ? t('Fait') : x.requise ? t('À faire') : t('Facultatif')}</Typo>
              </View>
            ))}
          </View>
        ) : null}

        <View style={styles.section}>
          <Typo niveau="headline">{t('Nature de la pièce d’identité')}</Typo>
          <View style={styles.vignettes}>
            {NATURES_PIECE.map((n) => (
              <Chip key={n.valeur} libelle={n.libelle} actif={nature === n.valeur} desactive={!modifiable} onPress={() => setNature(n.valeur)} />
            ))}
          </View>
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
                      onPress={() => ajouter(p.type, 'galerie', p.multiple)}
                    />
                    {p.pdf ? (
                      <Button
                        compact
                        variante="discret"
                        icone="document-text-outline"
                        label={t('PDF')}
                        disabled={enCours !== null}
                        onPress={() => ajouter(p.type, 'pdf')}
                      />
                    ) : null}
                  </View>
                )
              ) : null}
            </View>
          );
        })}

        <Entreprise />
      </ScrollView>

      {modifiable ? (
        <View style={[styles.action, { paddingBottom: insets.bottom + spacing.xs, borderTopColor: c.separateur, backgroundColor: c.fond }]}>
          {erreur ? (
            <Typo niveau="footnote" ton="erreur">
              {erreur}
            </Typo>
          ) : !complet ? (
            <Typo niveau="footnote" ton="secondaire">
              {nature ? t('Il manque une pièce obligatoire.') : t('Indiquez la nature de votre pièce d’identité.')}</Typo>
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

/**
 * NINEA / RCCM : déclarés ici, lus par l'équipe seule (le prestataire voit qu'ils sont
 * déclarés et vérifiés, jamais les numéros). Vérifiés, ils ouvrent l'acompte en ligne.
 */
function Entreprise() {
  const { c } = useTheme();
  const { etat, recharger } = useMonEntreprise();
  const [ninea, setNinea] = useState('');
  const [rccm, setRccm] = useState('');
  const [message, setMessage] = useState<{ texte: string; erreur: boolean } | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const declare = !!etat && (etat.ninea_declare || etat.rccm_declare);

  async function enregistrer() {
    setEnvoi(true);
    setMessage(null);
    const probleme = await declarerEntreprise(ninea, rccm);
    setEnvoi(false);
    if (probleme) return setMessage({ texte: probleme, erreur: true });
    setNinea('');
    setRccm('');
    setMessage({ texte: t('Enregistré. L’équipe vérifiera ce numéro.'), erreur: false });
    recharger();
  }

  return (
    <View style={[styles.bloc, { backgroundColor: c.surface, borderColor: c.surface }]}>
      <Typo niveau="headline">
        {t('NINEA ou RCCM')}
        {t(' · facultatif')}
      </Typo>
      <Typo niveau="footnote" ton="secondaire">
        {t('Aucun acompte ne passe encore par la plateforme : le client vous règle directement. Un NINEA ou un RCCM vérifié sera demandé le jour où les acomptes y passeront. Ces numéros ne sont visibles que de l’équipe Presta Konnect.')}
      </Typo>
      {declare ? (
        <Typo niveau="subheadline" ton={etat.verifie ? 'succes' : 'secondaire'}>
          {[etat.ninea_declare ? 'NINEA' : null, etat.rccm_declare ? 'RCCM' : null].filter(Boolean).join(' · ')}
          {' — '}
          {etat.verifie ? t('vérifié par l’équipe') : t('en attente de vérification')}
        </Typo>
      ) : null}
      <Champ libelle="NINEA" value={ninea} onChangeText={setNinea} placeholder="005123456 2G3" autoCapitalize="characters" autoCorrect={false} maxLength={13} />
      <Champ libelle="RCCM" value={rccm} onChangeText={setRccm} placeholder="SN-DKR-2020-A-12345" autoCapitalize="characters" autoCorrect={false} maxLength={40} />
      {declare ? (
        <Typo niveau="footnote" ton="tertiaire">
          {t('Saisir de nouveaux numéros remplace les précédents, qui seront à revérifier.')}</Typo>
      ) : null}
      {message ? (
        <Typo niveau="footnote" ton={message.erreur ? 'erreur' : 'secondaire'}>
          {message.texte}
        </Typo>
      ) : null}
      <Button
        compact
        variante="secondaire"
        label={t('Enregistrer')}
        loading={envoi}
        disabled={!ninea.trim() && !rccm.trim()}
        onPress={enregistrer}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  contenu: { paddingHorizontal: spacing.ecran, paddingBottom: spacing.xxl, gap: spacing.md },
  bloc: { borderRadius: radius.carte, borderWidth: 1, padding: spacing.md, gap: spacing.xs },
  section: { gap: spacing.xs, marginTop: spacing.xs },
  ligneRecap: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 32 },
  plein: { flex: 1 },
  vignettes: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  vignette: {
    width: 96,
    height: 96,
    borderRadius: radius.champ,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  grande: {
    width: '100%',
    aspectRatio: 4 / 3,
    borderRadius: radius.carte,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  documentGrand: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderRadius: radius.carte,
    padding: spacing.md,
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
