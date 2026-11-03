import { useMiseEnPage } from '../lib/miseEnPage';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, View, StyleSheet, ScrollView, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { Prestataire, PrestataireNotes } from '@presta/types';
import { BlurView } from 'expo-blur';
import { Image } from 'react-native';
import { Screen, Typo, Button, EnTete, BadgeVerifie, Chip, Etat, Chargement, Icone, Etoiles, PhotoEntiere, Visionneuse, ProchainesDates, useSignalement } from '../components';
import { elevation, mise, radius, spacing, useTheme } from '../theme';
import { supabase } from '../lib/supabase';
import { useSession } from '../lib/useSession';
import { fcfa, dateCourte, initiales as initialesDe } from '../lib/format';
import { useAvis } from '../lib/avis';
import { ouvrirConversation } from '../lib/messagerie';
import { useFavori } from '../lib/favoris';
import { useMouvementReduit } from '../lib/mouvement';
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
    <Screen padded={false} largeur={deuxColonnes ? 'large' : 'lecture'} pleinEcran={!deuxColonnes}>
      <ScrollView contentContainerStyle={deuxColonnes ? styles.contenu : styles.contenuMobile}>
        {deuxColonnes ? (
        <EnTete
          titre={fiche.nom_entreprise}
          sousTitre={[fiche.metier_libre || (fiche.categories?.label ? t(fiche.categories.label) : null), lieu].filter(Boolean).join(' · ')}
          droite={
            !estProprietaire ? (
              <Pressable
                onPress={connecte ? basculer : () => navigation.navigate('Auth', { mode: 'connexion' })}
                accessibilityRole="button"
                accessibilityLabel={favori ? t('Retirer des favoris') : t('Ajouter aux favoris')}
                accessibilityState={{ selected: favori }}
                hitSlop={8}
              >
                <CoeurAnime actif={favori}>
                  <Icone nom={favori ? 'heart' : 'heart-outline'} taille={26} couleur={favori ? c.laiton : c.texte} />
                </CoeurAnime>
              </Pressable>
            ) : undefined
          }
        />
        ) : (
          // Téléphone (charte « Orange », écran 03) : la photo principale bord à bord, boutons en verre.
          <View style={[styles.hero, { backgroundColor: c.surfaceHaute }]}>
            {fiche.photos.length ? (
              <Pressable
                onPress={() => setVue(0)}
                accessibilityRole="button"
                accessibilityLabel={t('Photo {n} sur {total}, voir en grand', { n: 1, total: fiche.photos.length })}
                style={StyleSheet.absoluteFill}
              >
                <Image source={{ uri: fiche.photos[0] }} style={StyleSheet.absoluteFill} resizeMode="cover" />
              </Pressable>
            ) : (
              <Icone nom="image-outline" taille={34} couleur={c.texteDesactive} />
            )}
            <View style={[styles.boutonsHero, { top: insets.top + 6 }]}>
              <BoutonVerre icone="chevron-back" libelle={t('Retour')} onPress={() => navigation.goBack()} />
              {!estProprietaire ? (
                <View style={styles.boutonsDroite}>
                <BoutonVerre icone="chatbubble-outline" libelle={t('Écrire')} onPress={ecrire} />
                <CoeurAnime actif={favori}>
                <BoutonVerre
                  icone={favori ? 'heart' : 'heart-outline'}
                  couleur={favori ? c.cta : undefined}
                  libelle={favori ? t('Retirer des favoris') : t('Ajouter aux favoris')}
                  selectionne={favori}
                  onPress={connecte ? basculer : () => navigation.navigate('Auth', { mode: 'connexion' })}
                />
                </CoeurAnime>
                </View>
              ) : null}
            </View>
          </View>
        )}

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
          <View style={[styles.panneau, { backgroundColor: c.fond }]}>
        <View style={styles.identite}>
          {fiche.verifie ? (
            <View
              style={[styles.verifie, { backgroundColor: c.soleil }]}
              accessibilityLabel={
                fiche.verifie_at
                  ? t('Identité et réalisations contrôlées · vérifié le {date}', { date: dateCourte(fiche.verifie_at) })
                  : t('Identité et réalisations contrôlées')
              }
            >
              <Icone nom="checkmark" taille={13} couleur={c.surLaiton} />
              <Typo niveau="caption1" couleur={c.surLaiton} style={styles.gras}>
                {t('Vérifié par Presta')}</Typo>
            </View>
          ) : null}
          <Typo niveau="title1" accessibilityRole="header">
            {fiche.nom_entreprise}
          </Typo>
          <View style={styles.metadonnees}>
            <Typo niveau="subheadline" ton="secondaire">
              {[fiche.metier_libre || (fiche.categories?.label ? t(fiche.categories.label) : null), fiche.quartier || fiche.ville].filter(Boolean).join(' · ')}
            </Typo>
            {nbAvis > 0 ? (
              <View style={styles.note}>
                <Icone nom="star" taille={14} couleur={c.texteSecondaire} />
                <Typo niveau="subheadline" ton="secondaire" chiffres>
                  {`${Number(notes?.note_moyenne).toLocaleString(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 })} (${nbAvis})`}
                </Typo>
              </View>
            ) : (
              <Typo niveau="subheadline" ton="secondaire">
                {t('Nouveau sur Presta Konnect')}</Typo>
            )}
          </View>
        </View>
        {fiche.photos.length > 1 ? (
          // Galerie : vignettes de 72, la première photo est déjà en tête.
          <View style={styles.vignettes}>
            {fiche.photos.slice(1, 4).map((url, i) => (
              <Pressable
                key={url}
                onPress={() => setVue(i + 1)}
                accessibilityRole="button"
                accessibilityLabel={t('Photo {n} sur {total}, voir en grand', { n: i + 2, total: fiche.photos.length })}
                style={[styles.vignette, { backgroundColor: c.surfaceAlt }]}
              >
                <Image source={{ uri: url }} style={StyleSheet.absoluteFill} resizeMode="cover" />
                {i === 2 && fiche.photos.length > 4 ? (
                  <View style={[StyleSheet.absoluteFill, styles.plus, { backgroundColor: c.voile }]}>
                    <Typo niveau="headline" couleur={c.surface}>{`+${fiche.photos.length - 4}`}</Typo>
                  </View>
                ) : null}
              </Pressable>
            ))}
          </View>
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
          </View>
        )}
      </ScrollView>

      {!estProprietaire && deuxColonnes ? (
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
      ) : !estProprietaire ? (
        // Téléphone : barre basse flottante en verre (tarif à gauche, Réserver en dégradé).
        <View style={[styles.barreFlottante, { bottom: Math.max(insets.bottom, 20), shadowColor: c.ombre }, elevation.flottant]}>
          <View style={[StyleSheet.absoluteFill, styles.verreBarre, { borderColor: c.bordure }]}>
            <BlurView intensity={60} tint="light" style={StyleSheet.absoluteFill} />
            <View style={[StyleSheet.absoluteFill, { backgroundColor: c.verre }]} />
          </View>
          {ouverture.erreur ? (
            <Typo niveau="footnote" ton="erreur">
              {ouverture.erreur}
            </Typo>
          ) : null}
          <View style={styles.boutons}>
            {fiche.a_partir_de_fcfa !== null ? (
              // Le tarif garde toute sa largeur : c'est le bouton qui s'adapte.
              <View style={styles.tarifBarre}>
                <Typo niveau="caption1" ton="secondaire">
                  {t('à partir de')}</Typo>
                <Typo niveau="headline" chiffres numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={styles.prixBarre}>
                  {fcfa(fiche.a_partir_de_fcfa)}
                </Typo>
              </View>
            ) : (
              null
            )}
            <View style={styles.reserver}>
              <Button
                serre
                label={actionPrincipale(prestations)}
                onPress={() =>
                  navigation.navigate('Demande', {
                    prestataireId,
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

/**
 * Le cœur grossit brièvement quand le prestataire entre dans les favoris, jamais au retrait ni à
 * l'ouverture. Un nouvel appui, la réduction des animations ou le départ de l'écran arrêtent le
 * ressort et remettent le cœur à sa taille.
 */
function CoeurAnime({ actif, children }: { actif: boolean; children: ReactNode }) {
  const reduit = useMouvementReduit();
  const [echelle] = useState(() => new Animated.Value(1));
  const precedent = useRef(actif);
  useEffect(() => {
    const ajoute = actif && !precedent.current;
    precedent.current = actif;
    if (!ajoute || reduit) return;
    echelle.setValue(0.8);
    const ressort = Animated.spring(echelle, { toValue: 1, friction: 3, tension: 160, useNativeDriver: true });
    ressort.start();
    return () => {
      ressort.stop();
      echelle.setValue(1);
    };
  }, [actif, reduit, echelle]);
  return <Animated.View style={{ transform: [{ scale: echelle }] }}>{children}</Animated.View>;
}

/** Bouton rond en verre posé sur la photo (retour, favori) : 44, blanc à 85 %, flou. */
function BoutonVerre({
  icone,
  libelle,
  onPress,
  couleur,
  selectionne,
}: {
  icone: React.ComponentProps<typeof Icone>['nom'];
  libelle: string;
  onPress: () => void;
  couleur?: string;
  selectionne?: boolean;
}) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={libelle}
      accessibilityState={selectionne === undefined ? undefined : { selected: selectionne }}
      style={({ pressed }) => [styles.verre, pressed && styles.presse]}
    >
      <BlurView intensity={40} tint="light" style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(255,255,255,0.85)' }]} />
      <Icone nom={icone} taille={22} couleur={couleur ?? c.texte} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  plein: { flex: 1 },
  flexible: { flexShrink: 1, flexGrow: 1, minWidth: 0 },
  retrecit: { flexShrink: 1, minWidth: 0 },
  gras: { fontWeight: '700' },
  presse: { opacity: 0.9, transform: [{ scale: 0.98 }] },
  contenuMobile: { paddingBottom: 130 },
  hero: { height: 290, alignItems: 'center', justifyContent: 'center' },
  boutonsHero: { position: 'absolute', left: 14, right: 14, flexDirection: 'row', justifyContent: 'space-between' },
  verre: { width: 44, height: 44, borderRadius: 22, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  panneau: {
    marginTop: -22,
    borderTopLeftRadius: radius.feuille,
    borderTopRightRadius: radius.feuille,
    paddingHorizontal: spacing.ecran,
    paddingTop: spacing.ecran,
    gap: spacing.md,
  },
  identite: { gap: 6 },
  verifie: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pilule,
  },
  vignettes: { flexDirection: 'row', gap: spacing.xs },
  vignette: { flex: 1, height: 72, borderRadius: 14, overflow: 'hidden' },
  plus: { alignItems: 'center', justifyContent: 'center' },
  barreFlottante: { position: 'absolute', left: 14, right: 14, padding: 10, paddingLeft: 12, borderRadius: 28, gap: spacing.xs },
  verreBarre: { borderRadius: 28, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
  boutonsDroite: { flexDirection: 'row', gap: spacing.xs },
  prixBarre: { fontSize: 16, lineHeight: 20, fontWeight: '800' },
  // Largeur nulle au départ, puis toute la place restante : le libellé du bouton s'y ajuste.
  reserver: { flexGrow: 1, flexShrink: 1, flexBasis: 0, width: 0 },
  tarifBarre: { flexShrink: 0, maxWidth: '45%' },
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
  metadonnees: { gap: spacing.xxs },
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
