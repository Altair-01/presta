import { useEffect, useRef, useState } from 'react';
import { Platform, View, StyleSheet, ScrollView, KeyboardAvoidingView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { TypeCreneau } from '@presta/types';
import { demandeReservation } from '@presta/schemas';
import { Screen, Typo, Button, EnTete, Calendrier, Segment, Chip, Champ, Mention, ChampsAdresse } from '../components';
import { radius, spacing, useTheme } from '../theme';
import { supabase } from '../lib/supabase';
import { useSession } from '../lib/useSession';
import { useCalendrier, heuresPossibles, heureLisible, hhmm } from '../lib/calendrier';
import { dateCourte } from '../lib/format';
import type { RootStackParamList } from '../navigation/types';
import { useHauteurClavier } from '../lib/clavier';
import { t } from '../lib/langue';

type Navigation = NativeStackScreenProps<RootStackParamList, 'Demande'>['navigation'];

const MODES: { valeur: TypeCreneau; libelle: string }[] = [
  { valeur: 'journee', libelle: t('Journée') },
  { valeur: 'horaire', libelle: t('À l’heure') },
  { valeur: 'periode', libelle: t('Période') },
];
const DUREES = [1, 2, 3, 4, 6, 8];

/**
 * Demande libre, pour une fiche qui ne propose encore aucune prestation. Elle
 * ouvre le fil de messages : le serveur en fait le premier message, avec le
 * créneau, le lieu, le nombre de personnes et le mot du client. Le compte n'est
 * demandé qu'à l'envoi, sans perdre la saisie.
 */
export function DemandeLibre({ prestataireId, navigation, date }: { prestataireId: string; navigation: Navigation; date?: string }) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const clavier = useHauteurClavier();
  const { session } = useSession();

  // Un jour choisi sur la fiche ouvre le calendrier sur son mois, déjà sélectionné.
  const depart = date ? new Date(`${date}T00:00:00`) : new Date();
  const [annee, setAnnee] = useState(depart.getFullYear());
  const [mois, setMois] = useState(depart.getMonth());
  const { jours, recharger } = useCalendrier(prestataireId, annee, mois);

  const [mode, setMode] = useState<TypeCreneau>('journee');
  const [debut, setDebut] = useState<string | null>(date ?? null);
  const [fin, setFin] = useState<string | null>(null);
  const [duree, setDuree] = useState(2);
  const [heure, setHeure] = useState<number | null>(null);
  const [lieu, setLieu] = useState('');
  // D4 : la zone part avec la demande, l'adresse précise à la confirmation (sauf partage).
  const [zone, setZone] = useState('');
  const [partageAdresse, setPartageAdresse] = useState(false);
  const [personnes, setPersonnes] = useState('');
  const [message, setMessage] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const enAttenteDeCompte = useRef(false);

  const jourChoisi = debut ? jours?.[debut] : undefined;
  const heures = mode === 'horaire' && jourChoisi ? heuresPossibles(jourChoisi, duree * 60) : [];

  function changerMois(decalage: -1 | 1) {
    const d = new Date(annee, mois + decalage, 1);
    setAnnee(d.getFullYear());
    setMois(d.getMonth());
  }

  function choisir(jour: string) {
    setErreur(null);
    setHeure(null);
    if (mode !== 'periode' || !debut || fin || jour <= debut) {
      setDebut(jour);
      setFin(null);
      return;
    }
    // Période : chaque jour intermédiaire doit être libre.
    const bloque = Object.values(jours ?? {}).some(
      (j) => j.jour > debut && j.jour < jour && j.etat !== 'libre',
    );
    if (bloque) {
      setErreur(t('Un jour de cette période n’est pas disponible.'));
      return;
    }
    setFin(jour);
  }

  function recapitulatif() {
    if (!debut) return null;
    if (mode === 'journee') return t('{date} · journée entière', { date: dateCourte(debut) });
    if (mode === 'horaire') {
      return heure === null
        ? t('{date} · choisissez une heure', { date: dateCourte(debut) })
        : `${dateCourte(debut)} · ${heureLisible(heure)} – ${heureLisible(heure + duree * 60)} (${duree} h)`;
    }
    return fin ? t('du {debut} au {fin}', { debut: dateCourte(debut), fin: dateCourte(fin) }) : t('{date} · choisissez la fin', { date: dateCourte(debut) });
  }

  async function envoyer() {
    const saisie = demandeReservation.safeParse({
      prestataire_id: prestataireId,
      type_creneau: mode,
      date_evenement: debut ?? '',
      ...(mode === 'horaire' ? { heure_debut: heure === null ? '' : hhmm(heure), duree_heures: duree } : {}),
      ...(mode === 'periode' ? { date_fin: fin ?? '' } : {}),
      lieu: lieu.trim() || undefined,
      zone: zone.trim() || undefined,
      partage_adresse: partageAdresse,
      nb_personnes: personnes ? Number(personnes) : undefined,
      message: message.trim() || undefined,
    });
    if (!debut) return setErreur(t('Choisissez une date.'));
    if (mode === 'horaire' && heure === null) return setErreur(t('Choisissez une heure de début.'));
    if (mode === 'periode' && !fin) return setErreur(t('Choisissez la date de fin.'));
    if (!saisie.success) return setErreur(t(saisie.error.issues[0].message));

    if (!session) {
      // Le compte n'est demandé qu'ici ; la saisie reste en place derrière.
      enAttenteDeCompte.current = true;
      navigation.navigate('Auth', { mode: 'inscription' });
      return;
    }

    setEnvoi(true);
    setErreur(null);
    const { data, error } = await supabase
      .from('reservations')
      .insert({ ...saisie.data, client_id: session.user.id })
      .select('id')
      .single();
    setEnvoi(false);

    if (error) {
      if (error.hint === 'creneau_indisponible') {
        setErreur(t('Ce créneau vient d’être pris. Choisissez-en un autre.'));
        recharger();
      } else if (error.hint === 'bloque') {
        setErreur(t('Ce prestataire n’est pas joignable.'));
      } else if (error.hint === 'propre_fiche') {
        setErreur(t('Vous ne pouvez pas réserver votre propre fiche.'));
      } else if (error.hint === 'trop_de_demandes') {
        setErreur(
          t('Vous avez déjà trois demandes en attente chez ce prestataire. Attendez sa réponse avant d’en envoyer une autre.'),
        );
      } else {
        setErreur(t('Demande non envoyée. Vérifiez votre connexion, puis réessayez.'));
      }
      return;
    }
    navigation.replace('Fil', { reservationId: data.id });
  }

  // Retour de la feuille de connexion : on envoie la demande restée en attente.
  useEffect(() => {
    if (session && enAttenteDeCompte.current) {
      enAttenteDeCompte.current = false;
      envoyer();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);

  const recap = recapitulatif();

  return (
    <Screen padded={false}>
      <KeyboardAvoidingView
        style={styles.plein}
        behavior={Platform.OS === 'android' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'android' ? insets.top : 0}
      >
        <ScrollView contentContainerStyle={styles.contenu} keyboardShouldPersistTaps="handled">
          <EnTete titre={t('Votre demande')} sousTitre={t('Elle ouvre la conversation avec le prestataire.')} />

          <Segment
            options={MODES}
            valeur={mode}
            onChange={(m) => {
              setMode(m);
              setFin(null);
              setHeure(null);
              setErreur(null);
            }}
          />

          <Calendrier
            annee={annee}
            mois={mois}
            jours={jours}
            debut={debut}
            fin={fin}
            onChoisir={choisir}
            onMois={changerMois}
          />

          {mode === 'horaire' && debut ? (
            <View style={styles.section}>
              <Typo niveau="headline">{t('Durée')}</Typo>
              <View style={styles.chips}>
                {DUREES.map((d) => (
                  <Chip
                    key={d}
                    libelle={`${d} h`}
                    actif={d === duree}
                    onPress={() => {
                      setDuree(d);
                      setHeure(null);
                    }}
                  />
                ))}
              </View>
              <View style={[styles.entete, styles.titreSection]}>
                <Typo niveau="headline">{t('Heure de début')}</Typo>
                <Mention requis />
              </View>
              {heures.length > 0 ? (
                <View style={styles.chips}>
                  {heures.map((h) => (
                    <Chip key={h} libelle={heureLisible(h)} actif={h === heure} onPress={() => setHeure(h)} />
                  ))}
                </View>
              ) : (
                <Typo niveau="subheadline" ton="secondaire">
                  {t('Aucun créneau de {duree} h libre ce jour-là. Réduisez la durée ou choisissez un autre jour.', { duree })}
                </Typo>
              )}
            </View>
          ) : null}

          <View style={styles.section}>
            <Typo niveau="headline">{t('Précisions pour le prestataire')}</Typo>
            <Champ libelle={t('Adresse précise')} requis={false} value={lieu} onChangeText={setLieu} placeholder={t('Rue, salle, repère')} maxLength={200} />
            <ChampsAdresse zone={zone} onZone={setZone} partage={partageAdresse} onPartage={setPartageAdresse} />
            <Champ
              libelle={t('Nombre de personnes')}
              requis={false}
              value={personnes}
              onChangeText={(t) => setPersonnes(t.replace(/\D/g, ''))}
              keyboardType="number-pad"
              maxLength={5}
            />
            <Champ
              libelle={t('Message')}
              requis={false}
              value={message}
              onChangeText={setMessage}
              placeholder={t('Occasion, attentes, questions…')}
              multiline
              maxLength={2000}
              style={styles.message}
            />
          </View>
        </ScrollView>

        <View style={[styles.action, { paddingBottom: (clavier || insets.bottom) + spacing.xs, borderTopColor: c.separateur, backgroundColor: c.fond }]}>
          {recap ? (
            <View style={[styles.recap, { backgroundColor: c.surface }]}>
              <Typo niveau="footnote" ton="secondaire">
                {t('Créneau demandé')}</Typo>
              <Typo niveau="subheadline" chiffres>
                {recap}
              </Typo>
            </View>
          ) : null}
          {erreur ? (
            <Typo niveau="footnote" ton="erreur">
              {erreur}
            </Typo>
          ) : null}
          <Button label={session ? t('Envoyer la demande') : t('Continuer')} onPress={envoyer} loading={envoi} />
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  entete: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.xs },
  plein: { flex: 1 },
  contenu: { paddingHorizontal: spacing.ecran, paddingBottom: spacing.xl, gap: spacing.md },
  section: { gap: spacing.xs, marginTop: spacing.xs },
  titreSection: { marginTop: spacing.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  message: { minHeight: 88, textAlignVertical: 'top' },
  action: { paddingHorizontal: spacing.ecran, paddingTop: spacing.sm, gap: spacing.xs, borderTopWidth: StyleSheet.hairlineWidth },
  recap: { borderRadius: radius.champ, paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
});
