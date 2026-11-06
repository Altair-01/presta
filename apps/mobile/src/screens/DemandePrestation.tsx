import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, View, StyleSheet, ScrollView, KeyboardAvoidingView, Switch, Pressable } from 'react-native';
import type { Reprise } from '@presta/schemas';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { JourCalendrier, PrestationAvecOptions, TypeCreneau } from '@presta/types';
import { Screen, Typo, Button, EnTete, Calendrier, Segment, Chip, Champ, Mention, QuestionDemande, ChampsAdresse } from '../components';
import { radius, spacing, useTheme } from '../theme';
import { supabase } from '../lib/supabase';
import { useSession } from '../lib/useSession';
import { useCalendrier, heuresPossibles, heureLisible, hhmm } from '../lib/calendrier';
import { dateCourte, fcfa } from '../lib/format';
import { prixAffiche, dureeAffichee, ACTION_PAR_MECANIQUE } from '../lib/prestations';
import type { RootStackParamList } from '../navigation/types';
import { useMargeClavier } from '../lib/clavier';
import { LIBELLES_FREQUENCE, libelleSerie, type FrequenceSerie } from '../lib/reservations';
import { t, tm, tc } from '../lib/langue';

type Navigation = NativeStackScreenProps<RootStackParamList, 'Demande'>['navigation'];

interface Props {
  prestataireId: string;
  prestation: PrestationAvecOptions;
  navigation: Navigation;
  /** Revenir au choix des prestations, quand la fiche en propose plusieurs. */
  onChanger?: () => void;
  /** Jour déjà choisi sur la fiche (« Prochaines dates »). */
  date?: string;
  /** « Réserver à nouveau » : réponses, options et quantité d'une réservation passée (jamais la date). */
  reprise?: Reprise;
}

/** Messages des garde-fous du serveur, dits du côté du client. */
const ERREURS: Record<string, string> = {
  creneau_indisponible: t('Ce créneau vient d’être pris. Choisissez-en un autre.'),
  trop_de_demandes: t('Vous avez déjà trois demandes en attente chez ce prestataire. Attendez sa réponse avant d’en envoyer une autre.'),
  prestation_invalide: t('Cette prestation n’est plus proposée. Revenez à la fiche du prestataire.'),
  option_invalide: t('Une option n’est plus proposée. Retirez-la, puis réessayez.'),
  urgence_non_proposee: t('Ce prestataire n’intervient pas en urgence pour cette prestation.'),
  serie_non_proposee: t('Cette prestation ne se réserve pas en série.'),
  bloque: t('Ce prestataire n’est pas joignable.'),
  propre_fiche: t('Vous ne pouvez pas réserver votre propre fiche.'),
};

/**
 * Date de livraison : une livraison n'occupe pas de créneau, un jour « complet » reste donc
 * choisissable ; un jour fermé ou passé, non (07/11/2026, le serveur refuse aussi un jour fermé).
 */
function joursDeLivraison(jours: Record<string, JourCalendrier>): Record<string, JourCalendrier> {
  const r: Record<string, JourCalendrier> = {};
  for (const [cle, j] of Object.entries(jours)) r[cle] = j.etat === 'pris' ? { ...j, etat: 'libre' } : j;
  return r;
}

/** Un jour AAAA-MM-JJ tel qu'il s'écrit dans le fuseau du téléphone. */
function jourLocal(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * Demande — ou réservation — d'une prestation précise. Elle en reprend les
 * questions, les options et la règle de prix, et adapte le choix du moment :
 * un créneau pour un rendez-vous, une journée pour un événement, une date de
 * livraison pour une commande, rien du tout pour une urgence.
 */
export function DemandePrestation({ prestataireId, prestation: p, navigation, onChanger, date, reprise }: Props) {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const margeClavier = useMargeClavier(insets.bottom);
  const { session } = useSession();

  // Un jour choisi sur la fiche ouvre le calendrier sur son mois, déjà sélectionné.
  const depart = date ? new Date(`${date}T00:00:00`) : new Date();
  const [annee, setAnnee] = useState(depart.getFullYear());
  const [mois, setMois] = useState(depart.getMonth());
  const { jours, recharger } = useCalendrier(prestataireId, annee, mois);

  const [urgence, setUrgence] = useState(false);
  const [repetition, setRepetition] = useState<FrequenceSerie | null>(null);
  const [fois, setFois] = useState(4);
  const [periode, setPeriode] = useState<'journee' | 'periode'>('journee');
  const [debut, setDebut] = useState<string | null>(date ?? null);
  const [fin, setFin] = useState<string | null>(null);
  const [heure, setHeure] = useState<number | null>(null);
  const [reponses, setReponses] = useState<Record<string, string>>(reprise?.reponses ?? {});
  const [quantite, setQuantite] = useState(reprise?.quantite ?? '');
  const [options, setOptions] = useState<Record<string, number>>(reprise?.options ?? {});
  const [message, setMessage] = useState('');
  // D4 : la zone part avec la demande, l'adresse précise à la confirmation (sauf partage).
  const [zone, setZone] = useState('');
  const [partageAdresse, setPartageAdresse] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const enAttenteDeCompte = useRef(false);

  const livraison = p.forme === 'delai';
  const rendezVous = p.forme === 'creneau';
  // Une date de livraison n'est pas un rendez-vous : aucune heure, et un jour « complet » se
  // choisit ; les jours fermés du prestataire restent exclus. `null` tant que le mois charge.
  const joursAffiches = useMemo(() => (jours && livraison ? joursDeLivraison(jours) : jours), [jours, livraison]);
  // La même prestation à intervalle régulier : ménage du mardi, cours du samedi.
  const serieOuverte = p.accepte_recurrence && !urgence && !livraison && periode === 'journee';
  const serie = serieOuverte && repetition ? { frequence: repetition, occurrences: fois } : null;

  // Pour une livraison, la date du calendrier répond aussi aux questions de date.
  const questions = p.champs.filter((q) => !(livraison && q.type === 'date'));
  const premierLieu = questions.find((q) => q.type === 'lieu')?.cle;
  const demandeQuantite = p.regle_prix === 'unite' || (p.regle_prix === 'heure' && !rendezVous);
  const libelleQuantite = p.regle_prix === 'unite' ? t('Nombre ({unite})', { unite: p.unite ? tm(p.unite) : t('unités') }) : t('Nombre d’heures');

  const jourChoisi = debut && jours ? jours[debut] : undefined;
  const heures = rendezVous && jourChoisi && p.duree_minutes ? heuresPossibles(jourChoisi, p.duree_minutes) : [];

  // Même calcul que le serveur ; il reste indicatif, le serveur a le dernier mot.
  const estimation = useMemo(() => {
    const totalOptions = p.prestation_options
      .filter((o) => options[o.id])
      .reduce((s, o) => s + o.prix_fcfa * options[o.id], 0);
    const q = Number(quantite) || 1;
    const heuresRdv = (p.duree_minutes ?? 60) / 60;
    const base =
      p.prix_fcfa === null
        ? null
        : p.regle_prix === 'fixe' || p.regle_prix === 'fourchette'
          ? p.prix_fcfa
          : p.regle_prix === 'unite'
            ? p.prix_fcfa * q
            : p.regle_prix === 'heure'
              ? Math.round(p.prix_fcfa * (rendezVous ? heuresRdv : q))
              : null;
    if (base === null) return null;
    const bas = base + totalOptions;
    return p.regle_prix === 'fourchette' && p.prix_max_fcfa !== null
      ? t('{min} à {max}', { min: fcfa(bas), max: fcfa(p.prix_max_fcfa + totalOptions) })
      : fcfa(bas);
  }, [p, options, quantite, rendezVous]);

  function changerMois(decalage: -1 | 1) {
    const d = new Date(annee, mois + decalage, 1);
    setAnnee(d.getFullYear());
    setMois(d.getMonth());
  }

  function choisir(jour: string) {
    setErreur(null);
    setHeure(null);
    if (periode !== 'periode' || !debut || fin || jour <= debut) {
      setDebut(jour);
      setFin(null);
      return;
    }
    const bloque = Object.values(jours ?? {}).some((j) => j.jour > debut && j.jour < jour && j.etat !== 'libre');
    if (bloque) return setErreur(t('Un jour de cette période n’est pas disponible.'));
    setFin(jour);
  }

  function basculerOption(id: string) {
    setOptions((o) => {
      const suivant = { ...o };
      if (suivant[id]) delete suivant[id];
      else suivant[id] = 1;
      return suivant;
    });
  }

  function recapitulatif(): string | null {
    if (urgence) return t('Urgence · dès que possible');
    if (!debut) return null;
    if (livraison) return t('À livrer pour le {date}', { date: dateCourte(debut) });
    if (rendezVous) {
      return heure === null
        ? t('{date} · choisissez une heure', { date: dateCourte(debut) })
        : `${dateCourte(debut)} · ${heureLisible(heure)} – ${heureLisible(heure + (p.duree_minutes ?? 60))}`;
    }
    if (periode === 'periode') return fin ? t('du {debut} au {fin}', { debut: dateCourte(debut), fin: dateCourte(fin) }) : t('{date} · choisissez la fin', { date: dateCourte(debut) });
    return t('{date} · journée entière', { date: dateCourte(debut) });
  }

  function recapitulatifComplet(): string | null {
    const base = recapitulatif();
    const repete = serie ? libelleSerie(serie.frequence, serie.occurrences) : null;
    return base && repete ? `${base} · ${repete}` : base;
  }

  async function envoyer() {
    setErreur(null);

    // Le moment : rien pour une urgence, sinon selon la forme.
    const date = urgence ? jourLocal(new Date()) : debut;
    if (!date) return setErreur(livraison ? t('Choisissez la date de livraison.') : t('Choisissez une date.'));
    let type: TypeCreneau = 'journee';
    let creneau: { heure_debut?: string; duree_heures?: number; date_fin?: string } = {};
    if (!urgence && rendezVous) {
      if (heure === null) return setErreur(t('Choisissez une heure.'));
      type = 'horaire';
      creneau = { heure_debut: hhmm(heure), duree_heures: (p.duree_minutes ?? 60) / 60 };
    } else if (!urgence && !livraison && periode === 'periode') {
      if (!fin) return setErreur(t('Choisissez la date de fin.'));
      type = 'periode';
      creneau = { date_fin: fin };
    }

    for (const q of questions) {
      if (q.requis && q.type !== 'photos' && !reponses[q.cle]?.trim()) {
        return setErreur(t('Répondez à « {libelle} ».', { libelle: tm(q.libelle) }));
      }
    }
    if (demandeQuantite && !Number(quantite)) return setErreur(t('Indiquez : {quoi}.', { quoi: libelleQuantite.toLowerCase() }));

    if (!session) {
      enAttenteDeCompte.current = true;
      navigation.navigate('Auth', { mode: 'inscription' });
      return;
    }

    // Les réponses de date suivent le calendrier pour une livraison.
    const reponsesEnvoyees = { ...reponses };
    if (livraison) {
      for (const q of p.champs) if (q.type === 'date') reponsesEnvoyees[q.cle] = dateCourte(date);
    }
    // Le lieu et le nombre de personnes restent aussi dans leurs colonnes : les
    // builds déjà installées les affichent.
    const lieu = p.champs.find((q) => q.type === 'lieu' && reponsesEnvoyees[q.cle]);
    const personnes = p.champs.find((q) => ['nb_invites', 'nb_personnes'].includes(q.cle) && reponsesEnvoyees[q.cle]);

    setEnvoi(true);
    const { data, error } = await supabase
      .from('reservations')
      .insert({
        prestataire_id: prestataireId,
        client_id: session.user.id,
        prestation_id: p.id,
        date_evenement: date,
        type_creneau: type,
        ...creneau,
        urgence,
        reponses: reponsesEnvoyees,
        options_choisies: Object.entries(options).map(([id, n]) => ({ id, quantite: n })),
        quantite: demandeQuantite ? Number(quantite) : null,
        lieu: lieu ? reponsesEnvoyees[lieu.cle].slice(0, 200) : null,
        zone: zone.trim() || null,
        partage_adresse: partageAdresse,
        nb_personnes: personnes ? Number(reponsesEnvoyees[personnes.cle]) || null : null,
        message: message.trim() || null,
        serie_frequence: serie?.frequence ?? null,
        serie_occurrences: serie?.occurrences ?? null,
      })
      .select('id')
      .single();
    setEnvoi(false);

    if (error) {
      if (error.hint === 'creneau_indisponible') recharger();
      setErreur(
        (error.hint && ERREURS[error.hint]) ||
          // Messages du serveur, en français : on en garde la donnée, pas la phrase.
          (error.hint === 'reponse_manquante'
            ? t('Répondez à « {libelle} ».', { libelle: tm(error.message.replace(/^Réponse manquante : /, '')) })
            : null) ||
          (error.hint === 'serie_indisponible'
            ? t('Le prestataire n’est pas libre le {date}. Choisissez un autre jour, ou moins de répétitions.', {
                date: error.message.match(/\d{2}\/\d{2}\/\d{4}/)?.[0] ?? '',
              })
            : null) ||
          t('Demande non envoyée. Vérifiez votre connexion, puis réessayez.'),
      );
      return;
    }
    // Le fil s'ouvre : c'est là que se joignent les photos et que la réponse arrivera.
    navigation.replace('Fil', { reservationId: data.id });
  }

  useEffect(() => {
    if (session && enAttenteDeCompte.current) {
      enAttenteDeCompte.current = false;
      envoyer();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);

  const recap = recapitulatifComplet();
  const sousTitre = [prixAffiche(p), dureeAffichee(p.duree_minutes)].filter(Boolean).join(' · ');

  return (
    <Screen padded={false}>
      <KeyboardAvoidingView
        style={styles.plein}
        behavior={Platform.OS === 'android' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'android' ? insets.top : 0}
      >
        <ScrollView contentContainerStyle={styles.contenu} keyboardShouldPersistTaps="handled">
          <EnTete titre={tc(p.titre)} sousTitre={sousTitre} />
          {reprise ? (
            <Typo niveau="footnote" ton="secondaire">
              {t('Reprise de votre précédente réservation. Le tarif et les disponibilités sont ceux d’aujourd’hui : choisissez une nouvelle date.')}
            </Typo>
          ) : null}
          {onChanger ? <Button label={t('Choisir une autre prestation')} variante="discret" compact onPress={onChanger} /> : null}

          {p.accepte_urgence ? (
            <View style={[styles.bascule, styles.carte, { backgroundColor: c.surface }]}>
              <View style={styles.plein}>
                <Typo niveau="headline">{t('C’est urgent')}</Typo>
                <Typo niveau="footnote" ton="secondaire">
                  {t('Pas de date à choisir : le prestataire vous répond dès que possible.')}</Typo>
              </View>
              <Switch
                value={urgence}
                onValueChange={(v) => {
                  setUrgence(v);
                  setErreur(null);
                }}
                trackColor={{ true: c.laiton, false: c.surfaceAlt }}
                thumbColor={c.texte}
                accessibilityLabel={t('C’est urgent')}
              />
            </View>
          ) : null}

          {!urgence ? (
            <View style={styles.section}>
              <View style={styles.entete}>
                <Typo niveau="headline">{livraison ? t('Pour quand ?') : rendezVous ? t('Quel jour ?') : t('Quelle date ?')}</Typo>
                <Mention requis />
              </View>
              {!livraison && !rendezVous ? (
                <Segment
                  options={[
                    { valeur: 'journee', libelle: t('Une journée') },
                    { valeur: 'periode', libelle: t('Plusieurs jours') },
                  ]}
                  valeur={periode}
                  onChange={(v) => {
                    setPeriode(v);
                    setFin(null);
                  }}
                />
              ) : null}
              <Calendrier
                annee={annee}
                mois={mois}
                jours={joursAffiches}
                debut={debut}
                fin={fin}
                onChoisir={choisir}
                onMois={changerMois}
              />
              {rendezVous && debut ? (
                heures.length > 0 ? (
                  <View style={styles.chips}>
                    {heures.map((h) => (
                      <Chip key={h} libelle={heureLisible(h)} actif={h === heure} onPress={() => setHeure(h)} />
                    ))}
                  </View>
                ) : (
                  <Typo niveau="subheadline" ton="secondaire">
                    {t('Plus de créneau de {duree} libre ce jour-là. Choisissez un autre jour.', { duree: dureeAffichee(p.duree_minutes) ?? '' })}
                  </Typo>
                )
              ) : null}
            </View>
          ) : null}

          {serieOuverte ? (
            <View style={styles.section}>
              <Typo niveau="headline">{t('Répéter')}</Typo>
              <View style={styles.chips}>
                <Chip libelle={t('Une fois')} actif={repetition === null} onPress={() => setRepetition(null)} />
                {(Object.keys(LIBELLES_FREQUENCE) as FrequenceSerie[]).map((f) => (
                  <Chip key={f} libelle={LIBELLES_FREQUENCE[f]} actif={repetition === f} onPress={() => setRepetition(f)} />
                ))}
              </View>
              {repetition ? (
                <>
                  <Typo niveau="subheadline" ton="secondaire">
                    {t('Combien de fois, en comptant la première ?')}</Typo>
                  <View style={styles.chips}>
                    {[2, 4, 6, 8, 12].map((n) => (
                      <Chip key={n} libelle={t('{n} fois', { n })} actif={fois === n} onPress={() => setFois(n)} />
                    ))}
                  </View>
                </>
              ) : null}
            </View>
          ) : null}

          {questions.length > 0 || demandeQuantite ? (
            <View style={styles.section}>
              <Typo niveau="headline">{t('Votre besoin')}</Typo>
              {demandeQuantite ? (
                <Champ
                  libelle={libelleQuantite}
                  requis
                  value={quantite}
                  onChangeText={(t) => setQuantite(t.replace(/\D/g, ''))}
                  keyboardType="number-pad"
                  maxLength={5}
                />
              ) : null}
              {questions.map((q) => (
                <Fragment key={q.cle}>
                  <QuestionDemande champ={q} valeur={reponses[q.cle] ?? ''} onChange={(v) => setReponses((r) => ({ ...r, [q.cle]: v }))} />
                  {/* D4 : la zone et le partage suivent la question du lieu, pas les options. */}
                  {q.cle === premierLieu ? (
                    <ChampsAdresse zone={zone} onZone={setZone} partage={partageAdresse} onPartage={setPartageAdresse} />
                  ) : null}
                </Fragment>
              ))}
            </View>
          ) : null}

          {p.prestation_options.length > 0 ? (
            <View style={styles.section}>
              <Typo niveau="headline">{t('Options')}</Typo>
              {p.prestation_options.map((o) => {
                const n = options[o.id] ?? 0;
                return (
                  <View key={o.id} style={[styles.option, { backgroundColor: c.surface }]}>
                    <Pressable
                      style={styles.plein}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: n > 0 }}
                      onPress={() => basculerOption(o.id)}
                    >
                      <Typo niveau="body">{tm(o.libelle)}</Typo>
                      <Typo niveau="footnote" ton="laiton" chiffres>
                        + {fcfa(o.prix_fcfa)}
                        {o.quantite_max > 1 ? t(' l’unité') : ''}
                      </Typo>
                    </Pressable>
                    {n > 0 && o.quantite_max > 1 ? (
                      <View style={styles.compteur}>
                        <Button label="−" variante="discret" compact onPress={() => setOptions((x) => ({ ...x, [o.id]: Math.max(1, n - 1) }))} />
                        <Typo niveau="headline" chiffres>
                          {n}
                        </Typo>
                        <Button
                          label="+"
                          variante="discret"
                          compact
                          onPress={() => setOptions((x) => ({ ...x, [o.id]: Math.min(o.quantite_max, n + 1) }))}
                        />
                      </View>
                    ) : null}
                    <Switch
                      value={n > 0}
                      onValueChange={() => basculerOption(o.id)}
                      trackColor={{ true: c.laiton, false: c.surfaceAlt }}
                      thumbColor={c.texte}
                      accessibilityLabel={tm(o.libelle)}
                    />
                  </View>
                );
              })}
            </View>
          ) : null}

          <View style={styles.section}>
            <Champ
              libelle={t('Message')}
              requis={false}
              value={message}
              onChangeText={setMessage}
              placeholder={t('Tout ce qui peut aider le prestataire')}
              multiline
              maxLength={2000}
              style={styles.long}
            />
          </View>
        </ScrollView>

        <View style={[styles.action, { paddingBottom: margeClavier + spacing.xs, borderTopColor: c.separateur, backgroundColor: c.fond }]}>
          {recap || estimation ? (
            <View style={[styles.recap, { backgroundColor: c.surface }]}>
              {recap ? (
                <Typo niveau="subheadline" chiffres>
                  {recap}
                </Typo>
              ) : null}
              {estimation ? (
                <Typo niveau="footnote" ton="laiton" chiffres>
                  {serie ? t('Estimation : {prix} par date', { prix: estimation }) : t('Estimation : {prix}', { prix: estimation })}
                </Typo>
              ) : null}
            </View>
          ) : null}
          {erreur ? (
            <Typo niveau="footnote" ton="erreur">
              {erreur}
            </Typo>
          ) : null}
          <Button
            label={session ? (urgence ? t('Envoyer la demande urgente') : ACTION_PAR_MECANIQUE[p.mecanique]) : t('Continuer')}
            onPress={envoyer}
            loading={envoi}
          />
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
  carte: { borderRadius: radius.carte, padding: spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  bascule: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  option: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radius.carte, padding: spacing.sm },
  compteur: { flexDirection: 'row', alignItems: 'center', gap: spacing.xxs },
  long: { minHeight: 88, textAlignVertical: 'top' },
  action: { paddingHorizontal: spacing.ecran, paddingTop: spacing.sm, gap: spacing.xs, borderTopWidth: StyleSheet.hairlineWidth },
  recap: { borderRadius: radius.champ, paddingHorizontal: spacing.md, paddingVertical: spacing.xs, gap: 2 },
});
