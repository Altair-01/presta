import { useMiseEnPage } from '../lib/miseEnPage';
import { useCallback, useEffect, useState } from 'react';
import { View, StyleSheet, ScrollView, Switch, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { Disponibilite } from '@presta/types';
import { plageHebdo } from '@presta/schemas';
import { Screen, Typo, Button, EnTete, Calendrier, Icone, Chargement, Etat, EtatEchec, Chip } from '../components';
import { radius, size, spacing, useTheme } from '../theme';
import { supabase } from '../lib/supabase';
import { useMaFiche } from '../lib/prestataire';
import { hhmm, heureLisible, iso, useCalendrier } from '../lib/calendrier';
import { dateCourte } from '../lib/format';
import type { RootStackParamList } from '../navigation/types';
import { t } from '../lib/langue';
import { useConfirmerAbandon } from '../lib/abandon';

type Props = NativeStackScreenProps<RootStackParamList, 'MesDisponibilites'>;
type Jour = { ouvert: boolean; debut: number; fin: number };

const JOURS = [t('Lundi'), t('Mardi'), t('Mercredi'), t('Jeudi'), t('Vendredi'), t('Samedi'), t('Dimanche')];
const PAR_DEFAUT: Jour = { ouvert: false, debut: 9 * 60, fin: 18 * 60 };
const PAS = 36; // visuel ; hitSlop rend la cible à 44 pt
const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));

function Pas({ valeur, onChange, min, max, libelle }: {
  valeur: number; onChange: (v: number) => void; min: number; max: number; libelle: string;
}) {
  const { c } = useTheme();
  const bouton = (icone: 'remove' | 'add', delta: number, desactive: boolean) => (
    <Pressable
      onPress={() => onChange(valeur + delta)}
      disabled={desactive}
      hitSlop={(size.cible - PAS) / 2}
      accessibilityRole="button"
      accessibilityLabel={`${libelle} : ${delta < 0 ? t('plus tôt') : t('plus tard')}`}
      style={[styles.pas, { backgroundColor: c.surfaceAlt, opacity: desactive ? 0.35 : 1 }]}
    >
      <Icone nom={icone} taille={18} couleur={c.texte} />
    </Pressable>
  );
  return (
    <View style={styles.pasBloc} accessibilityLabel={`${libelle} ${heureLisible(valeur)}`}>
      {bouton('remove', -30, valeur - 30 < min)}
      <Typo niveau="headline" chiffres style={styles.pasValeur}>
        {heureLisible(valeur)}
      </Typo>
      {bouton('add', 30, valeur + 30 > max)}
    </View>
  );
}

/**
 * Planning du prestataire : horaires récurrents de la semaine, et exceptions
 * datées (jour fermé, ou horaires particuliers). Les demandes des clients
 * sont vérifiées côté serveur contre ce planning.
 */
export function MesDisponibilitesScreen(_: Props) {
  const mep = useMiseEnPage();
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const { fiche, erreur: erreurFiche, recharger: rechargerFiche } = useMaFiche();
  const [semaine, setSemaine] = useState<Jour[] | null>(null);
  const [exceptions, setExceptions] = useState<Disponibilite[]>([]);
  const [annee, setAnnee] = useState(new Date().getFullYear());
  const [mois, setMois] = useState(new Date().getMonth());
  const [jourChoisi, setJourChoisi] = useState<string | null>(null);
  const [message, setMessage] = useState<{ ton: 'succes' | 'erreur'; texte: string } | null>(null);
  const [envoi, setEnvoi] = useState(false);
  // Chargement raté : on le dit, et rien ne s'enregistre par-dessus le vrai
  // planning, qu'on n'a pas pu lire.
  const [echec, setEchec] = useState(false);
  // Clients servis en même temps : un salon à trois fauteuils en prend trois à 10 h.
  const [capacite, setCapacite] = useState(1);
  // Semaine et capacité telles qu'enregistrées : ce qui en diffère n'est pas encore sauvé.
  const [enregistre, setEnregistre] = useState<{ semaine: Jour[]; capacite: number } | null>(null);
  useEffect(() => {
    if (fiche) setCapacite(fiche.capacite);
  }, [fiche]);
  const modifie = !!enregistre && !!semaine && JSON.stringify({ semaine, capacite }) !== JSON.stringify(enregistre);
  useConfirmerAbandon(modifie);
  const { jours, recharger: rechargerCalendrier } = useCalendrier(fiche?.id, annee, mois);

  const charger = useCallback(async () => {
    if (!fiche) return;
    setEchec(false);
    const [{ data: hebdo, error: eHebdo }, { data: except, error: eExcept }] = await Promise.all([
      supabase.from('disponibilites_hebdo').select('*').eq('prestataire_id', fiche.id),
      supabase
        .from('disponibilites')
        .select('*')
        .eq('prestataire_id', fiche.id)
        .gte('date', iso(new Date()))
        .order('date'),
    ]);
    if (eHebdo || eExcept) return setEchec(true);
    const plan = JOURS.map(() => ({ ...PAR_DEFAUT }));
    for (const p of hebdo ?? []) {
      plan[p.jour_semaine - 1] = { ouvert: true, debut: minutes(p.heure_debut), fin: minutes(p.heure_fin) };
    }
    setSemaine(plan);
    setEnregistre((avant) => ({ semaine: plan, capacite: avant?.capacite ?? fiche.capacite }));
    setExceptions(except ?? []);
    rechargerCalendrier();
  }, [fiche, rechargerCalendrier]);

  useEffect(() => {
    charger();
  }, [charger]);

  function modifier(i: number, changement: Partial<Jour>) {
    setMessage(null);
    setSemaine((s) => s && s.map((j, k) => (k === i ? { ...j, ...changement } : j)));
  }

  async function enregistrerSemaine() {
    if (!fiche || !semaine) return;
    const plages = semaine
      .map((j, i) => ({ jour_semaine: i + 1, heure_debut: hhmm(j.debut), heure_fin: hhmm(j.fin), ouvert: j.ouvert }))
      .filter((p) => p.ouvert)
      .map(({ ouvert: _o, ...p }) => p);
    for (const p of plages) {
      const v = plageHebdo.safeParse(p);
      if (!v.success) {
        return setMessage({ ton: 'erreur', texte: `${JOURS[p.jour_semaine - 1]} : ${t(v.error.issues[0].message)}` });
      }
    }
    setEnvoi(true);
    // Une seule transaction côté serveur : le planning est remplacé en entier, ou pas du tout.
    const { error } = await supabase.rpc('enregistrer_semaine', { plages, ...(capacite !== fiche.capacite ? { capacite } : {}) });
    setEnvoi(false);
    if (!error) setEnregistre({ semaine, capacite });
    setMessage(
      error
        ? { ton: 'erreur', texte: t('Planning non enregistré. Vérifiez votre connexion.') }
        : { ton: 'succes', texte: t('Planning enregistré.') },
    );
    charger();
  }

  async function exception(disponible: boolean | null) {
    if (!fiche || !jourChoisi) return;
    const { error } = await supabase.rpc('definir_exception', { jour: jourChoisi, ...(disponible !== null ? { disponible } : {}) });
    if (error) return setMessage({ ton: 'erreur', texte: t('Jour non modifié. Vérifiez votre connexion.') });
    setJourChoisi(null);
    charger();
  }

  if (echec) {
    return (
      <Screen>
        <EnTete titre={t('Mes disponibilités')} />
        <Etat
          icone="cloud-offline-outline"
          titre={t('Impossible de charger votre planning.')}
          explication={t('Rien n’a été modifié. Vérifiez votre connexion, puis réessayez.')}
          action={{ label: t('Réessayer'), onPress: charger }}
        />
      </Screen>
    );
  }
  if (erreurFiche && fiche === undefined) {
    return (
      <Screen>
        <EnTete titre={t('Mes disponibilités')} />
        <EtatEchec onReessayer={rechargerFiche} />
      </Screen>
    );
  }
  if (fiche === undefined || (fiche && semaine === null)) {
    return (
      <Screen>
        <EnTete titre={t('Mes disponibilités')} />
        <Chargement />
      </Screen>
    );
  }
  if (!fiche) {
    return (
      <Screen>
        <EnTete titre={t('Mes disponibilités')} />
        <Etat
          icone="storefront-outline"
          titre={t('Créez d’abord votre fiche')}
          explication={t('Le planning se rattache à votre fiche prestataire.')}
        />
      </Screen>
    );
  }

  const aucunHoraire = semaine!.every((j) => !j.ouvert);
  const exceptionChoisie = exceptions.find((e) => e.date === jourChoisi);
  const jourFerme = jourChoisi ? jours?.[jourChoisi]?.etat === 'ferme' : false;
  const deuxColonnes = mep.large;

  return (
    <Screen padded={false} largeur={deuxColonnes ? 'large' : 'lecture'}>
      <ScrollView contentContainerStyle={styles.contenu}>
        <EnTete titre={t('Mes disponibilités')} sousTitre={t('Les clients ne peuvent demander que des créneaux ouverts.')} />

        {aucunHoraire ? (
          <View style={[styles.info, { backgroundColor: c.surface, borderColor: c.avertissement }]}>
            <Icone nom="information-circle-outline" taille={20} couleur={c.avertissement} />
            <Typo niveau="subheadline" ton="secondaire" style={styles.plein}>
              {t('Aucun horaire défini : les clients peuvent demander n’importe quel jour. Ouvrez vos jours de travail ci-dessous.')}</Typo>
          </View>
        ) : null}

        {deuxColonnes ? (
          // Grand écran : le planning de la semaine à gauche, les exceptions (calendrier) à droite.
          <View style={styles.colonnes}>
            <View style={styles.colonne}>
            <Typo niveau="title3">{t('Chaque semaine')}</Typo>
            <View style={styles.liste}>
              {semaine!.map((j, i) => (
                <View key={JOURS[i]} style={[styles.jour, { backgroundColor: c.surface }]}>
                  <View style={styles.jourEntete}>
                    <Typo niveau="body" ton={j.ouvert ? 'primaire' : 'tertiaire'}>
                      {JOURS[i]}
                    </Typo>
                    <View style={styles.bascule}>
                      <Typo niveau="footnote" ton="secondaire">
                        {j.ouvert ? t('Ouvert') : t('Fermé')}
                      </Typo>
                      <Switch
                        value={j.ouvert}
                        onValueChange={(v) => modifier(i, { ouvert: v })}
                        trackColor={{ true: c.laiton, false: c.surfaceAlt }}
                        thumbColor={c.texte}
                        accessibilityLabel={t('{jour} ouvert', { jour: JOURS[i] })}
                      />
                    </View>
                  </View>
                  {j.ouvert ? (
                    <View style={styles.heures}>
                      <Pas libelle={t('Début')} valeur={j.debut} min={0} max={j.fin - 30} onChange={(v) => modifier(i, { debut: v })} />
                      <Icone nom="arrow-forward" taille={16} couleur={c.texteTertiaire} />
                      <Pas libelle={t('Fin')} valeur={j.fin} min={j.debut + 30} max={23 * 60 + 30} onChange={(v) => modifier(i, { fin: v })} />
                    </View>
                  ) : null}
                </View>
              ))}
            </View>
            <View style={styles.capacite}>
              <Typo niveau="headline">{t('Clients en même temps')}</Typo>
              <Typo niveau="footnote" ton="secondaire">
                {t('Au-delà, le créneau est complet. Un seul si vous travaillez seul ; plus si vous avez des fauteuils ou une équipe.')}</Typo>
              <View style={styles.chips}>
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <Chip
                    key={n}
                    libelle={String(n)}
                    actif={capacite === n}
                    onPress={() => {
                      setMessage(null);
                      setCapacite(n);
                    }}
                  />
                ))}
              </View>
            </View>
            {message ? (
              <Typo niveau="footnote" ton={message.ton} accessibilityLiveRegion="polite">
                {message.texte}
              </Typo>
            ) : modifie ? (
              <Typo niveau="footnote" ton="secondaire">
                {t('Planning modifié, pas encore enregistré.')}</Typo>
            ) : null}
            <Button variante="secondaire" label={t('Enregistrer le planning')} onPress={enregistrerSemaine} loading={envoi} />
            </View>
            <View style={styles.colonne}>
            <Typo niveau="title3">
              {t('Exceptions')}</Typo>
            <Typo niveau="subheadline" ton="secondaire">
              {t('Choisissez un jour pour le fermer ou l’ouvrir exceptionnellement.')}</Typo>
            <Calendrier
              annee={annee}
              mois={mois}
              jours={jours}
              debut={jourChoisi}
              toutSelectionnable
              onChoisir={setJourChoisi}
              onMois={(d) => {
                const x = new Date(annee, mois + d, 1);
                setAnnee(x.getFullYear());
                setMois(x.getMonth());
              }}
            />
            {jourChoisi ? (
              <View style={[styles.panneau, { backgroundColor: c.surface }]}>
                <Typo niveau="headline">{dateCourte(jourChoisi)}</Typo>
                <View style={styles.actions}>
                  {jourFerme ? (
                    <Button variante="secondaire" compact label={t('Ouvrir ce jour')} icone="checkmark-circle-outline" onPress={() => exception(true)} />
                  ) : (
                    <Button variante="secondaire" compact label={t('Fermer ce jour')} icone="close-circle-outline" onPress={() => exception(false)} />
                  )}
                  {exceptionChoisie ? (
                    <Button variante="discret" compact label={t('Revenir au planning')} onPress={() => exception(null)} />
                  ) : null}
                </View>
              </View>
            ) : null}

            {exceptions.map((e) => (
              <View key={e.id} style={[styles.exception, { backgroundColor: c.surface }]}>
                <Icone
                  nom={e.disponible ? 'checkmark-circle' : 'close-circle'}
                  taille={20}
                  couleur={e.disponible ? c.succes : c.erreur}
                />
                <Typo niveau="body" style={styles.plein}>
                  {dateCourte(e.date)}
                </Typo>
                <Typo niveau="footnote" ton="secondaire">
                  {e.disponible ? t('Ouvert exceptionnellement') : t('Fermé')}
                </Typo>
              </View>
            ))}
            </View>
          </View>
        ) : (
          <>
            <Typo niveau="title3">{t('Chaque semaine')}</Typo>
            <View style={styles.liste}>
              {semaine!.map((j, i) => (
                <View key={JOURS[i]} style={[styles.jour, { backgroundColor: c.surface }]}>
                  <View style={styles.jourEntete}>
                    <Typo niveau="body" ton={j.ouvert ? 'primaire' : 'tertiaire'}>
                      {JOURS[i]}
                    </Typo>
                    <View style={styles.bascule}>
                      <Typo niveau="footnote" ton="secondaire">
                        {j.ouvert ? t('Ouvert') : t('Fermé')}
                      </Typo>
                      <Switch
                        value={j.ouvert}
                        onValueChange={(v) => modifier(i, { ouvert: v })}
                        trackColor={{ true: c.laiton, false: c.surfaceAlt }}
                        thumbColor={c.texte}
                        accessibilityLabel={t('{jour} ouvert', { jour: JOURS[i] })}
                      />
                    </View>
                  </View>
                  {j.ouvert ? (
                    <View style={styles.heures}>
                      <Pas libelle={t('Début')} valeur={j.debut} min={0} max={j.fin - 30} onChange={(v) => modifier(i, { debut: v })} />
                      <Icone nom="arrow-forward" taille={16} couleur={c.texteTertiaire} />
                      <Pas libelle={t('Fin')} valeur={j.fin} min={j.debut + 30} max={23 * 60 + 30} onChange={(v) => modifier(i, { fin: v })} />
                    </View>
                  ) : null}
                </View>
              ))}
            </View>
            <View style={styles.capacite}>
              <Typo niveau="headline">{t('Clients en même temps')}</Typo>
              <Typo niveau="footnote" ton="secondaire">
                {t('Au-delà, le créneau est complet. Un seul si vous travaillez seul ; plus si vous avez des fauteuils ou une équipe.')}</Typo>
              <View style={styles.chips}>
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <Chip
                    key={n}
                    libelle={String(n)}
                    actif={capacite === n}
                    onPress={() => {
                      setMessage(null);
                      setCapacite(n);
                    }}
                  />
                ))}
              </View>
            </View>
            {message ? (
              <Typo niveau="footnote" ton={message.ton} accessibilityLiveRegion="polite">
                {message.texte}
              </Typo>
            ) : modifie ? (
              <Typo niveau="footnote" ton="secondaire">
                {t('Planning modifié, pas encore enregistré.')}</Typo>
            ) : null}
            <Button variante="secondaire" label={t('Enregistrer le planning')} onPress={enregistrerSemaine} loading={envoi} />
            <Typo niveau="title3" style={styles.titreSection}>
              {t('Exceptions')}</Typo>
            <Typo niveau="subheadline" ton="secondaire">
              {t('Choisissez un jour pour le fermer ou l’ouvrir exceptionnellement.')}</Typo>
            <Calendrier
              annee={annee}
              mois={mois}
              jours={jours}
              debut={jourChoisi}
              toutSelectionnable
              onChoisir={setJourChoisi}
              onMois={(d) => {
                const x = new Date(annee, mois + d, 1);
                setAnnee(x.getFullYear());
                setMois(x.getMonth());
              }}
            />
            {jourChoisi ? (
              <View style={[styles.panneau, { backgroundColor: c.surface }]}>
                <Typo niveau="headline">{dateCourte(jourChoisi)}</Typo>
                <View style={styles.actions}>
                  {jourFerme ? (
                    <Button variante="secondaire" compact label={t('Ouvrir ce jour')} icone="checkmark-circle-outline" onPress={() => exception(true)} />
                  ) : (
                    <Button variante="secondaire" compact label={t('Fermer ce jour')} icone="close-circle-outline" onPress={() => exception(false)} />
                  )}
                  {exceptionChoisie ? (
                    <Button variante="discret" compact label={t('Revenir au planning')} onPress={() => exception(null)} />
                  ) : null}
                </View>
              </View>
            ) : null}

            {exceptions.map((e) => (
              <View key={e.id} style={[styles.exception, { backgroundColor: c.surface }]}>
                <Icone
                  nom={e.disponible ? 'checkmark-circle' : 'close-circle'}
                  taille={20}
                  couleur={e.disponible ? c.succes : c.erreur}
                />
                <Typo niveau="body" style={styles.plein}>
                  {dateCourte(e.date)}
                </Typo>
                <Typo niveau="footnote" ton="secondaire">
                  {e.disponible ? t('Ouvert exceptionnellement') : t('Fermé')}
                </Typo>
              </View>
            ))}
          </>
        )}
        <View style={{ height: insets.bottom }} />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  capacite: { gap: spacing.xs, marginTop: spacing.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  plein: { flex: 1 },
  contenu: { paddingHorizontal: spacing.ecran, paddingBottom: spacing.xl, gap: spacing.sm },
  info: { flexDirection: 'row', gap: spacing.xs, borderRadius: radius.carte, borderWidth: 1, padding: spacing.md },
  liste: { gap: spacing.xs },
  colonnes: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.lg },
  colonne: { flex: 1, minWidth: 0, gap: spacing.sm },
  jour: { borderRadius: radius.carte, paddingHorizontal: spacing.md, paddingVertical: spacing.xs },
  jourEntete: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: size.cible },
  bascule: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  heures: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: spacing.xs },
  pasBloc: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  pas: { width: PAS, height: PAS, borderRadius: radius.champ, alignItems: 'center', justifyContent: 'center' },
  pasValeur: { minWidth: 56, textAlign: 'center' },
  titreSection: { marginTop: spacing.lg },
  panneau: { borderRadius: radius.carte, padding: spacing.md, gap: spacing.sm },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  exception: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radius.champ, padding: spacing.md },
});
