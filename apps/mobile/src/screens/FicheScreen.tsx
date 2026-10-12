import { useMiseEnPage } from '../lib/miseEnPage';
import { useEffect, useState } from 'react';
import { View, StyleSheet, ScrollView, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { Prestataire, PrestataireNotes } from '@presta/types';
import { Screen, Typo, Button, EnTete, BadgeVerifie, Chip, Etat, Chargement, Icone, Etoiles, PhotoEntiere, Visionneuse, ProchainesDates, useSignalement } from '../components';
import { mise, radius, spacing, useTheme } from '../theme';
import { supabase } from '../lib/supabase';
import { useSession } from '../lib/useSession';
import { fcfa, dateCourte, initiales as initialesDe } from '../lib/format';
import { useAvis } from '../lib/avis';
import { ouvrirConversation } from '../lib/messagerie';
import { useFavori } from '../lib/favoris';
import { usePrestations, prixAffiche, dureeAffichee, actionPrincipale, ACTION_PAR_MECANIQUE, LIBELLES_FORME } from '../lib/prestations';
import type { RootStackParamList } from '../navigation/types';
import { locale, t, tc } from '../lib/langue';

type Props = NativeStackScreenProps<RootStackParamList, 'Fiche'>;
type Fiche = Prestataire & { categories: { label: string } | null };

/** Les photos de la fiche, entières : leur largeur suit leurs proportions. */
const HAUTEUR_PHOTO = 200;

export function FicheScreen({ route, navigation }: Props) {
  const mep = useMiseEnPage();
  const { prestataireId } = route.params;
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { session } = useSession();
  const [fiche, setFiche] = useState<Fiche | null | undefined>(undefined);
  const [notes, setNotes] = useState<PrestataireNotes | null>(null);
  const { avis } = useAvis(prestataireId);
  const { prestations } = usePrestations(prestataireId);
  const [ouverture, setOuverture] = useState<{ encours: boolean; erreur?: string }>({ encours: false });
  const { favori, basculer, connecte } = useFavori(prestataireId);
  const signalement = useSignalement();
  const [vue, setVue] = useState<number | null>(null);

  // Une question avant de réserver : la conversation s'ouvre sans engagement.
  async function ecrire() {
    if (!session) return navigation.navigate('Auth', { mode: 'connexion' });
    setOuverture({ encours: true });
    const resultat = await ouvrirConversation(prestataireId);
    if ('erreur' in resultat) return setOuverture({ encours: false, erreur: resultat.erreur });
    setOuverture({ encours: false });
    navigation.navigate('Fil', { conversationId: resultat.id });
  }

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
        <EnTete titre={t('Prestataire')} />
        <Etat icone="alert-circle-outline" titre={t('Fiche introuvable')} explication={t('Ce profil n’est plus publié.')} />
      </Screen>
    );
  }

  const estProprietaire = fiche.profil_id === session?.user.id;
  const nbAvis = Number(notes?.nb_avis ?? 0);
  const lieu = [fiche.quartier, fiche.ville].filter(Boolean).join(', ');
  const deuxColonnes = mep.large;

  return (
    <Screen padded={false} largeur={deuxColonnes ? 'large' : 'lecture'}>
      <ScrollView contentContainerStyle={styles.contenu}>
        <EnTete
          titre={fiche.nom_entreprise}
          sousTitre={[fiche.categories?.label ? t(fiche.categories.label) : null, lieu].filter(Boolean).join(' · ')}
          droite={
            !estProprietaire ? (
              <Pressable
                onPress={connecte ? basculer : () => navigation.navigate('Auth', { mode: 'connexion' })}
                accessibilityRole="button"
                accessibilityLabel={favori ? t('Retirer des favoris') : t('Ajouter aux favoris')}
                accessibilityState={{ selected: favori }}
                hitSlop={8}
              >
                <Icone nom={favori ? 'heart' : 'heart-outline'} taille={26} couleur={favori ? c.laiton : c.texte} />
              </Pressable>
            ) : undefined
          }
        />

        {deuxColonnes ? (
          // Grand écran (iPad en paysage, 13 pouces) : ce qu'on regarde à gauche,
          // ce qu'on décide à droite (note, badge, dates, prestations).
          <View style={styles.colonnes}>
            <View style={styles.colonnePrincipale}>
        {fiche.photos.length ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={[styles.galerie, deuxColonnes && styles.galerieColonne]}
            contentContainerStyle={[styles.photos, deuxColonnes && styles.photosColonne]}
          >
            {fiche.photos.map((url, i) => (
              <PhotoEntiere
                key={url}
                uri={url}
                hauteur={HAUTEUR_PHOTO}
                onPress={() => setVue(i)}
                libelle={t('Photo {n} sur {total}, voir en grand', { n: i + 1, total: fiche.photos.length })}
              />
            ))}
          </ScrollView>
        ) : null}
        <Visionneuse photos={fiche.photos} index={vue} onFermer={() => setVue(null)} />
        {fiche.description ? (
          <View style={styles.section}>
            <Typo niveau="title3">{t('Présentation')}</Typo>
            <Typo niveau="body" ton="secondaire">
              {fiche.description}
            </Typo>
          </View>
        ) : null}
        {avis?.length ? (
          <View style={styles.section}>
            <Typo niveau="title3">{t('Avis')}</Typo>
            <View style={styles.repartition}>
              {[5, 4, 3, 2, 1].map((n) => {
                const part = avis.filter((a) => a.note === n).length / avis.length;
                return (
                  <View key={n} style={styles.barreLigne}>
                    <Typo niveau="caption1" ton="secondaire" chiffres style={styles.barreNote}>
                      {n}
                    </Typo>
                    <View style={[styles.barre, { backgroundColor: c.surfaceAlt }]}>
                      <View
                        style={[styles.barrePleine, { backgroundColor: c.laiton, width: `${Math.round(part * 100)}%` }]}
                      />
                    </View>
                    <Typo niveau="caption1" ton="tertiaire" chiffres style={styles.barrePart}>
                      {Math.round(part * 100)} %
                    </Typo>
                  </View>
                );
              })}
            </View>
            {avis.map((a) => (
              <View key={a.id} style={[styles.avis, { backgroundColor: c.surface }]}>
                <View style={styles.avisEntete}>
                  <View style={[styles.avatar, { backgroundColor: c.surfaceHaute }]}>
                    <Typo niveau="footnote" ton="secondaire">
                      {a.initiales || initialesDe(a.prenom)}
                    </Typo>
                  </View>
                  <View style={styles.plein}>
                    <Typo niveau="subheadline">{a.prenom || t('Client')}</Typo>
                    <Typo niveau="caption1" ton="tertiaire">
                      {t('{date} · prestation réalisée', { date: dateCourte(a.created_at) })}
                    </Typo>
                  </View>
                  <Etoiles note={a.note} taille={14} />
                </View>
                {a.commentaire ? (
                  <Typo niveau="body" ton="secondaire">
                    {a.commentaire}
                  </Typo>
                ) : null}
                {session && !estProprietaire ? (
                  <Pressable onPress={() => signalement.ouvrir('avis', a.id)} accessibilityRole="button" hitSlop={8}>
                    <Typo niveau="caption1" ton="tertiaire">
                      {t('Signaler cet avis')}
                    </Typo>
                  </Pressable>
                ) : null}
              </View>
            ))}
          </View>
        ) : null}
        {fiche.zones_intervention.length > 0 ? (
          <View style={styles.section}>
            <Typo niveau="title3">{t('Zone d’intervention')}</Typo>
            <View style={styles.chips}>
              {fiche.zones_intervention.map((z) => (
                <Chip key={z} libelle={z} />
              ))}
            </View>
          </View>
        ) : null}
        {session && !estProprietaire ? (
          <Button variante="discret" label={t('Signaler cette fiche')} onPress={() => signalement.ouvrir('prestataire', prestataireId)} />
        ) : null}
            </View>
            <View style={styles.colonneLaterale}>
        <View style={styles.ligne}>
          {nbAvis > 0 ? (
            <View style={styles.note}>
              <Icone nom="star" taille={16} couleur={c.laiton} />
              <Typo niveau="headline" chiffres>
                {Number(notes?.note_moyenne).toLocaleString(locale(), { minimumFractionDigits: 1 })}
              </Typo>
              <Typo niveau="subheadline" ton="secondaire">
                {t('· {n} avis', { n: nbAvis })}
              </Typo>
            </View>
          ) : (
            <Typo niveau="subheadline" ton="secondaire">
              {t('Nouveau sur Presta Konnect')}</Typo>
          )}
        </View>
        {fiche.verifie ? <BadgeVerifie taille="bandeau" depuis={fiche.verifie_at} /> : null}
        <ProchainesDates
          prestataireId={prestataireId}
          enColonne={deuxColonnes}
          onChoisir={
            estProprietaire
              ? undefined
              : (date) =>
                  navigation.navigate('Demande', {
                    prestataireId,
                    prestationId: prestations?.length === 1 ? prestations[0].id : undefined,
                    date,
                  })
          }
        />
        {prestations?.length ? (
          <View style={styles.section}>
            <Typo niveau="title3">{t('Prestations')}</Typo>
            {prestations.map((p) => {
              const details = [dureeAffichee(p.duree_minutes), LIBELLES_FORME[p.forme]].filter(Boolean).join(' · ');
              const options = p.prestation_options.length;
              return (
                <Pressable
                  key={p.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${tc(p.titre)}, ${prixAffiche(p)}. ${ACTION_PAR_MECANIQUE[p.mecanique]}`}
                  disabled={estProprietaire}
                  onPress={() => navigation.navigate('Demande', { prestataireId, prestationId: p.id })}
                  style={({ pressed }) => [
                    styles.prestation,
                    { backgroundColor: pressed ? c.surfaceAlt : c.surface },
                  ]}
                >
                  <View style={styles.plein}>
                    <Typo niveau="headline">{tc(p.titre)}</Typo>
                    <Typo niveau="subheadline" ton="laiton" chiffres>
                      {prixAffiche(p)}
                    </Typo>
                    <Typo niveau="footnote" ton="tertiaire">
                      {details}
                      {options ? (options > 1 ? t(' · {n} options', { n: options }) : t(' · {n} option', { n: options })) : ''}
                    </Typo>
                    {p.description ? (
                      <Typo niveau="footnote" ton="secondaire" numberOfLines={2}>
                        {p.description}
                      </Typo>
                    ) : null}
                  </View>
                  {!estProprietaire ? <Icone nom="chevron-forward" taille={18} couleur={c.texteTertiaire} /> : null}
                </Pressable>
              );
            })}
          </View>
        ) : fiche.a_partir_de_fcfa !== null ? (
          <View style={[styles.bloc, { backgroundColor: c.surface }]}>
            <Typo niveau="footnote" ton="secondaire">
              {t('Tarif indicatif')}</Typo>
            <Typo niveau="title2" ton="laiton" chiffres>
              {t('à partir de {prix}', { prix: fcfa(fiche.a_partir_de_fcfa) })}
            </Typo>
          </View>
        ) : null}
            </View>
          </View>
        ) : (
          <>
        <View style={styles.ligne}>
          {nbAvis > 0 ? (
            <View style={styles.note}>
              <Icone nom="star" taille={16} couleur={c.laiton} />
              <Typo niveau="headline" chiffres>
                {Number(notes?.note_moyenne).toLocaleString(locale(), { minimumFractionDigits: 1 })}
              </Typo>
              <Typo niveau="subheadline" ton="secondaire">
                {t('· {n} avis', { n: nbAvis })}
              </Typo>
            </View>
          ) : (
            <Typo niveau="subheadline" ton="secondaire">
              {t('Nouveau sur Presta Konnect')}</Typo>
          )}
        </View>
        {fiche.verifie ? <BadgeVerifie taille="bandeau" depuis={fiche.verifie_at} /> : null}
        {fiche.photos.length ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={[styles.galerie, deuxColonnes && styles.galerieColonne]}
            contentContainerStyle={[styles.photos, deuxColonnes && styles.photosColonne]}
          >
            {fiche.photos.map((url, i) => (
              <PhotoEntiere
                key={url}
                uri={url}
                hauteur={HAUTEUR_PHOTO}
                onPress={() => setVue(i)}
                libelle={t('Photo {n} sur {total}, voir en grand', { n: i + 1, total: fiche.photos.length })}
              />
            ))}
          </ScrollView>
        ) : null}
        <Visionneuse photos={fiche.photos} index={vue} onFermer={() => setVue(null)} />
        <ProchainesDates
          prestataireId={prestataireId}
          enColonne={deuxColonnes}
          onChoisir={
            estProprietaire
              ? undefined
              : (date) =>
                  navigation.navigate('Demande', {
                    prestataireId,
                    prestationId: prestations?.length === 1 ? prestations[0].id : undefined,
                    date,
                  })
          }
        />
        {prestations?.length ? (
          <View style={styles.section}>
            <Typo niveau="title3">{t('Prestations')}</Typo>
            {prestations.map((p) => {
              const details = [dureeAffichee(p.duree_minutes), LIBELLES_FORME[p.forme]].filter(Boolean).join(' · ');
              const options = p.prestation_options.length;
              return (
                <Pressable
                  key={p.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${tc(p.titre)}, ${prixAffiche(p)}. ${ACTION_PAR_MECANIQUE[p.mecanique]}`}
                  disabled={estProprietaire}
                  onPress={() => navigation.navigate('Demande', { prestataireId, prestationId: p.id })}
                  style={({ pressed }) => [
                    styles.prestation,
                    { backgroundColor: pressed ? c.surfaceAlt : c.surface },
                  ]}
                >
                  <View style={styles.plein}>
                    <Typo niveau="headline">{tc(p.titre)}</Typo>
                    <Typo niveau="subheadline" ton="laiton" chiffres>
                      {prixAffiche(p)}
                    </Typo>
                    <Typo niveau="footnote" ton="tertiaire">
                      {details}
                      {options ? (options > 1 ? t(' · {n} options', { n: options }) : t(' · {n} option', { n: options })) : ''}
                    </Typo>
                    {p.description ? (
                      <Typo niveau="footnote" ton="secondaire" numberOfLines={2}>
                        {p.description}
                      </Typo>
                    ) : null}
                  </View>
                  {!estProprietaire ? <Icone nom="chevron-forward" taille={18} couleur={c.texteTertiaire} /> : null}
                </Pressable>
              );
            })}
          </View>
        ) : fiche.a_partir_de_fcfa !== null ? (
          <View style={[styles.bloc, { backgroundColor: c.surface }]}>
            <Typo niveau="footnote" ton="secondaire">
              {t('Tarif indicatif')}</Typo>
            <Typo niveau="title2" ton="laiton" chiffres>
              {t('à partir de {prix}', { prix: fcfa(fiche.a_partir_de_fcfa) })}
            </Typo>
          </View>
        ) : null}
        {fiche.description ? (
          <View style={styles.section}>
            <Typo niveau="title3">{t('Présentation')}</Typo>
            <Typo niveau="body" ton="secondaire">
              {fiche.description}
            </Typo>
          </View>
        ) : null}
        {avis?.length ? (
          <View style={styles.section}>
            <Typo niveau="title3">{t('Avis')}</Typo>
            <View style={styles.repartition}>
              {[5, 4, 3, 2, 1].map((n) => {
                const part = avis.filter((a) => a.note === n).length / avis.length;
                return (
                  <View key={n} style={styles.barreLigne}>
                    <Typo niveau="caption1" ton="secondaire" chiffres style={styles.barreNote}>
                      {n}
                    </Typo>
                    <View style={[styles.barre, { backgroundColor: c.surfaceAlt }]}>
                      <View
                        style={[styles.barrePleine, { backgroundColor: c.laiton, width: `${Math.round(part * 100)}%` }]}
                      />
                    </View>
                    <Typo niveau="caption1" ton="tertiaire" chiffres style={styles.barrePart}>
                      {Math.round(part * 100)} %
                    </Typo>
                  </View>
                );
              })}
            </View>
            {avis.map((a) => (
              <View key={a.id} style={[styles.avis, { backgroundColor: c.surface }]}>
                <View style={styles.avisEntete}>
                  <View style={[styles.avatar, { backgroundColor: c.surfaceHaute }]}>
                    <Typo niveau="footnote" ton="secondaire">
                      {a.initiales || initialesDe(a.prenom)}
                    </Typo>
                  </View>
                  <View style={styles.plein}>
                    <Typo niveau="subheadline">{a.prenom || t('Client')}</Typo>
                    <Typo niveau="caption1" ton="tertiaire">
                      {t('{date} · prestation réalisée', { date: dateCourte(a.created_at) })}
                    </Typo>
                  </View>
                  <Etoiles note={a.note} taille={14} />
                </View>
                {a.commentaire ? (
                  <Typo niveau="body" ton="secondaire">
                    {a.commentaire}
                  </Typo>
                ) : null}
                {session && !estProprietaire ? (
                  <Pressable onPress={() => signalement.ouvrir('avis', a.id)} accessibilityRole="button" hitSlop={8}>
                    <Typo niveau="caption1" ton="tertiaire">
                      {t('Signaler cet avis')}
                    </Typo>
                  </Pressable>
                ) : null}
              </View>
            ))}
          </View>
        ) : null}
        {session && !estProprietaire ? (
          <Button variante="discret" label={t('Signaler cette fiche')} onPress={() => signalement.ouvrir('prestataire', prestataireId)} />
        ) : null}
        {fiche.zones_intervention.length > 0 ? (
          <View style={styles.section}>
            <Typo niveau="title3">{t('Zone d’intervention')}</Typo>
            <View style={styles.chips}>
              {fiche.zones_intervention.map((z) => (
                <Chip key={z} libelle={z} />
              ))}
            </View>
          </View>
        ) : null}
          </>
        )}
      </ScrollView>

      {!estProprietaire ? (
        <View style={[styles.action, { paddingBottom: insets.bottom + spacing.xs, borderTopColor: c.separateur, backgroundColor: c.fond }]}>
          {ouverture.erreur ? (
            <Typo niveau="footnote" ton="erreur">
              {ouverture.erreur}
            </Typo>
          ) : null}
          <View style={styles.boutons}>
            <Button
              compact
              variante="secondaire"
              label={t('Écrire')}
              icone="chatbubble-outline"
              loading={ouverture.encours}
              onPress={ecrire}
            />
            <View style={styles.plein}>
              <Button
                label={actionPrincipale(prestations)}
                onPress={() =>
                  navigation.navigate('Demande', {
                    prestataireId,
                    // Une seule prestation : inutile de faire choisir.
                    prestationId: prestations?.length === 1 ? prestations[0].id : undefined,
                  })
                }
              />
            </View>
          </View>
        </View>
      ) : null}
      {signalement.feuille}
    </Screen>
  );
}

const styles = StyleSheet.create({
  plein: { flex: 1 },
  repartition: { gap: 4, paddingVertical: spacing.xxs },
  barreLigne: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  barreNote: { width: 10 },
  barre: { flex: 1, height: 6, borderRadius: 3, overflow: 'hidden' },
  barrePleine: { height: 6, borderRadius: 3 },
  barrePart: { width: 46, textAlign: 'right' },
  avis: { borderRadius: radius.carte, padding: spacing.sm, gap: spacing.xs },
  avisEntete: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  avatar: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  contenu: { paddingHorizontal: spacing.ecran, paddingBottom: spacing.xxl, gap: spacing.md },
  ligne: { flexDirection: 'row', alignItems: 'center' },
  note: { flexDirection: 'row', alignItems: 'center', gap: spacing.xxs },
  bloc: { borderRadius: radius.carte, padding: spacing.md, gap: 2 },
  prestation: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radius.carte, padding: spacing.md },
  section: { gap: spacing.xs, marginTop: spacing.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  // La rangée de photos va d'un bord à l'autre de l'écran.
  galerie: { marginHorizontal: -spacing.ecran },
  // En colonne, la rangée de photos reste dans sa colonne.
  galerieColonne: { marginHorizontal: 0 },
  photosColonne: { paddingHorizontal: 0 },
  photos: { gap: spacing.xs, paddingHorizontal: spacing.ecran },
  colonnes: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.lg },
  colonnePrincipale: { flex: 1, minWidth: 0, gap: spacing.lg },
  colonneLaterale: { width: mise.panneau + 40, gap: spacing.lg },
  action: { paddingHorizontal: spacing.ecran, paddingTop: spacing.sm, gap: spacing.xs, borderTopWidth: StyleSheet.hairlineWidth },
  boutons: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
});
