import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Screen, Typo, Button, EnTete, Champ, Chargement, Etat, Icone, PhotoEntiere, Visionneuse } from '../components';
import { radius, spacing, useTheme } from '../theme';
import type { RootStackParamList } from '../navigation/types';
import {
  MOTIFS_LITIGE,
  chargerLitige,
  libelleMotifLitige,
  libelleStatutLitige,
  ouvrirLitige,
  repondreLitige,
  BUCKET_LITIGES,
  TAILLE_MAX_PREUVE,
  type LitigeDetail,
  type PreuveLitige,
} from '../lib/litiges';
import { useUrlSignee } from '../lib/pieceJointe';
import { choisirImages, demanderChoix } from '../lib/image';
import { choisirPdf, estPdf, ouvrirDocument } from '../lib/document';
import { fcfa, dateCourte } from '../lib/format';
import { locale, t } from '../lib/langue';

type Props = NativeStackScreenProps<RootStackParamList, 'Litige'>;

/** Une preuve déposée dans le litige : photo entière, ou PDF à ouvrir. */
function Preuve({ chemin }: { chemin: string }) {
  const { c } = useTheme();
  const url = useUrlSignee(chemin, BUCKET_LITIGES);
  const [enGrand, setEnGrand] = useState(false);
  if (!url) return <ActivityIndicator color={c.laitonTexte} style={styles.attente} />;
  if (estPdf(chemin)) {
    return (
      <Button compact variante="secondaire" icone="document-text-outline" label={t('Ouvrir le PDF')} onPress={() => ouvrirDocument(url)} />
    );
  }
  return (
    <>
      <PhotoEntiere uri={url} largeurMax={260} hauteurMax={260} onPress={() => setEnGrand(true)} libelle={t('Pièce jointe, voir en grand')} />
      <Visionneuse photos={[url]} index={enGrand ? 0 : null} onFermer={() => setEnGrand(false)} />
    </>
  );
}

/**
 * Un litige : l'ouvrir sur une réservation, puis échanger avec l'équipe et
 * l'autre partie, preuves à l'appui (photo ou PDF).
 */
export function LitigeScreen({ route, navigation }: Props) {
  const { c } = useTheme();
  const params = route.params;
  const [litigeId, setLitigeId] = useState<string | null>('litigeId' in params ? params.litigeId : null);
  const [detail, setDetail] = useState<LitigeDetail | null | undefined>(undefined);
  const [motif, setMotif] = useState<string | null>(null);
  const [texte, setTexte] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [preuve, setPreuve] = useState<{ fichier: PreuveLitige; nom: string } | null>(null);

  const charger = useCallback(() => {
    if (litigeId) chargerLitige(litigeId).then(setDetail);
  }, [litigeId]);
  useEffect(charger, [charger]);

  async function ouvrir() {
    if (!('reservationId' in params)) return;
    setEnvoi(true);
    setErreur(null);
    const r = await ouvrirLitige(params.reservationId, motif ?? '', texte);
    setEnvoi(false);
    if ('erreur' in r) return setErreur(r.erreur);
    setTexte('');
    setLitigeId(r.id);
  }

  async function repondre() {
    if (!litigeId) return;
    setEnvoi(true);
    setErreur(null);
    const probleme = await repondreLitige(litigeId, texte, preuve?.fichier);
    setEnvoi(false);
    if (probleme) return setErreur(probleme);
    setTexte('');
    setPreuve(null);
    charger();
  }

  async function joindre() {
    const source = await demanderChoix(t('Joindre une preuve'), [
      { valeur: 'appareil', libelle: t('Prendre une photo') },
      { valeur: 'galerie', libelle: t('Choisir dans la galerie') },
      { valeur: 'pdf', libelle: t('Document PDF') },
    ]);
    if (!source) return;
    setErreur(null);
    if (source === 'pdf') {
      const choisi = await choisirPdf(TAILLE_MAX_PREUVE);
      if (!choisi) return;
      if ('erreur' in choisi) return setErreur(choisi.erreur);
      return setPreuve({ fichier: choisi, nom: choisi.nom });
    }
    const [uri] = await choisirImages(source);
    if (uri) setPreuve({ fichier: { uri }, nom: t('Photo') });
  }

  // Ouverture d'un litige
  if (!litigeId) {
    return (
      <Screen scroll>
        <EnTete titre={t('Signaler un problème')} />
        <Typo niveau="body" ton="secondaire">
          {t('L’équipe Presta Konnect examine le litige avec vous et l’autre partie. Vos échanges restent dans le litige.')}
        </Typo>
        <View style={styles.pile}>
          {MOTIFS_LITIGE.map((m) => (
            <Pressable
              key={m}
              onPress={() => setMotif(m)}
              accessibilityRole="radio"
              accessibilityState={{ checked: motif === m }}
              style={[styles.motif, { borderColor: motif === m ? c.laiton : c.bordure, backgroundColor: c.surface }]}
            >
              <Icone nom={motif === m ? 'radio-button-on' : 'radio-button-off'} taille={20} couleur={motif === m ? c.laiton : c.texteTertiaire} />
              <Typo niveau="body">{libelleMotifLitige(m)}</Typo>
            </Pressable>
          ))}
        </View>
        <Champ libelle={t('Que s’est-il passé ?')} value={texte} onChangeText={setTexte} multiline maxLength={4000} />
        {erreur ? (
          <Typo niveau="footnote" ton="erreur">
            {erreur}
          </Typo>
        ) : null}
        <Button label={t('Ouvrir le litige')} loading={envoi} onPress={ouvrir} />
      </Screen>
    );
  }

  if (detail === undefined) return <Chargement />;
  if (detail === null) {
    return (
      <Screen>
        <EnTete titre={t('Litige')} />
        <Etat icone="alert-circle-outline" titre={t('Litige introuvable')} />
      </Screen>
    );
  }
  const clos = ['resolu', 'rejete', 'clos'].includes(detail.litige.statut);
  const role = (r: string) => ({ client: t('Client'), prestataire: t('Prestataire'), equipe: t('Équipe Presta Konnect') })[r] ?? r;

  return (
    <Screen scroll>
      <EnTete titre={libelleMotifLitige(detail.litige.motif)} sousTitre={`${detail.reservation.prestataire} · ${dateCourte(detail.reservation.date)}`} />
      <View style={[styles.bloc, { backgroundColor: c.surface }]}>
        <Typo niveau="footnote" ton="laiton">
          {libelleStatutLitige(detail.litige.statut)}
        </Typo>
        <Typo niveau="body">{detail.litige.description}</Typo>
        {detail.litige.decision ? (
          <>
            <Typo niveau="headline">{t('Décision de l’équipe')}</Typo>
            <Typo niveau="body" ton="secondaire">
              {detail.litige.decision}
            </Typo>
          </>
        ) : null}
        {detail.litige.remboursement_propose_fcfa !== null ? (
          <Typo niveau="footnote" ton="laiton">
            {t('Remboursement proposé : {montant} (à régler entre les parties : aucun paiement ne transite par la plateforme).', {
              montant: fcfa(detail.litige.remboursement_propose_fcfa),
            })}
          </Typo>
        ) : null}
      </View>
      <Typo niveau="title3">{t('Échanges')}</Typo>
      {detail.messages.length === 0 ? (
        <Typo niveau="footnote" ton="tertiaire">
          {t('Aucun échange pour l’instant.')}
        </Typo>
      ) : null}
      {detail.messages.map((m) => (
        <View key={m.id} style={[styles.bloc, { backgroundColor: m.de_moi ? c.surfaceHaute : c.surface }]}>
          <Typo niveau="caption1" ton="tertiaire">
            {m.de_moi ? t('Vous') : role(m.role)} · {new Date(m.le).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
          </Typo>
          <Typo niveau="body">{m.contenu}</Typo>
          {m.piece ? <Preuve chemin={m.piece} /> : null}
        </View>
      ))}
      {clos ? (
        <Typo niveau="footnote" ton="secondaire">
          {t('Ce litige est clos.')}
        </Typo>
      ) : (
        <>
          <Champ libelle={t('Votre message')} value={texte} onChangeText={setTexte} multiline maxLength={4000} />
          {preuve ? (
            <View style={[styles.preuve, { backgroundColor: c.surface }]}>
              <Icone nom={'octets' in preuve.fichier ? 'document-text-outline' : 'image-outline'} taille={20} couleur={c.laitonTexte} />
              <Typo niveau="subheadline" numberOfLines={1} style={styles.plein}>
                {preuve.nom}
              </Typo>
              <Pressable onPress={() => setPreuve(null)} accessibilityRole="button" accessibilityLabel={t('Retirer la pièce jointe')} hitSlop={10}>
                <Icone nom="close" taille={18} couleur={c.texte} />
              </Pressable>
            </View>
          ) : (
            <Button compact variante="discret" icone="attach" label={t('Joindre une photo ou un PDF')} onPress={joindre} />
          )}
          {erreur ? (
            <Typo niveau="footnote" ton="erreur">
              {erreur}
            </Typo>
          ) : null}
          <Button label={t('Envoyer')} loading={envoi} onPress={repondre} disabled={!texte.trim()} />
        </>
      )}
      <Button variante="discret" label={t('Retour')} onPress={() => navigation.goBack()} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  pile: { gap: spacing.xs },
  motif: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderWidth: 1, borderRadius: radius.champ, padding: spacing.sm },
  bloc: { borderRadius: radius.carte, padding: spacing.md, gap: spacing.xs },
  preuve: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, borderRadius: radius.champ, padding: spacing.sm },
  plein: { flex: 1 },
  attente: { alignSelf: 'flex-start' },
});
