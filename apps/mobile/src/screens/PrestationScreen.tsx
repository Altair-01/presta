import { useEffect, useState } from 'react';
import { View, StyleSheet, ScrollView, KeyboardAvoidingView, Switch, Alert, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import type { ChampDemande, FormeTemps, Mecanique, ReglePrix } from '@presta/types';
import { prestation as schemaPrestation, optionPrestation as schemaOption } from '@presta/schemas';
import { Screen, Typo, Button, EnTete, Champ, Chip, Chargement, Segment, Icone } from '../components';
import { radius, spacing, useTheme } from '../theme';
import { supabase } from '../lib/supabase';
import { useMaFiche } from '../lib/prestataire';
import { gabaritDuMetier, LIBELLES_REGLE } from '../lib/prestations';
import type { RootStackParamList } from '../navigation/types';
import { useHauteurClavier } from '../lib/clavier';

type Props = NativeStackScreenProps<RootStackParamList, 'Prestation'>;

/** Une option telle qu'éditée : l'identifiant manque tant qu'elle n'est pas enregistrée. */
type OptionSaisie = { id?: string; libelle: string; prix: string };

const MECANIQUES: { valeur: Mecanique; libelle: string }[] = [
  { valeur: 'instantanee', libelle: 'Directe' },
  { valeur: 'demande', libelle: 'Sur demande' },
  { valeur: 'devis', libelle: 'Sur devis' },
];

const EXPLICATION_MECANIQUE: Record<Mecanique, string> = {
  instantanee: 'Le client choisit un créneau libre et réserve aussitôt, sans attendre votre accord.',
  demande: 'Le client propose une date ; vous acceptez ou refusez.',
  devis: 'Le client décrit son besoin ; vous lui proposez un prix.',
};

// La récurrence et l'urgence ont leurs propres réglages : on ne les propose pas
// comme forme principale ici.
const FORMES: { valeur: FormeTemps; libelle: string }[] = [
  { valeur: 'creneau', libelle: 'Rendez-vous' },
  { valeur: 'journee', libelle: 'À la journée' },
  { valeur: 'delai', libelle: 'À livrer' },
];

const REGLES: ReglePrix[] = ['fixe', 'unite', 'heure', 'fourchette', 'devis'];

/** « 15 000 » ou « 15000 » → 15000 ; vide → undefined. */
function nombre(saisie: string): number | undefined {
  const propre = saisie.replace(/[\s  ]/g, '');
  return propre ? Number(propre) : undefined;
}

/** Création et modification d'une prestation, options comprises. */
export function PrestationScreen({ route, navigation }: Props) {
  const { prestationId } = route.params;
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const clavier = useHauteurClavier();
  const { fiche } = useMaFiche();

  const [pret, setPret] = useState(false);
  const [titre, setTitre] = useState('');
  const [description, setDescription] = useState('');
  const [mecanique, setMecanique] = useState<Mecanique>('demande');
  const [forme, setForme] = useState<FormeTemps>('journee');
  const [urgence, setUrgence] = useState(false);
  const [recurrence, setRecurrence] = useState(false);
  const [regle, setRegle] = useState<ReglePrix>('fixe');
  const [prix, setPrix] = useState('');
  const [prixMax, setPrixMax] = useState('');
  const [unite, setUnite] = useState('');
  const [duree, setDuree] = useState('');
  const [actif, setActif] = useState(true);
  const [options, setOptions] = useState<OptionSaisie[]>([]);
  const [idsInitiaux, setIdsInitiaux] = useState<string[]>([]);
  const [champs, setChamps] = useState<ChampDemande[]>([]);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);

  // Existante : on la relit. Nouvelle : on part du gabarit du métier.
  useEffect(() => {
    if (!fiche) return;
    let vivant = true;

    if (prestationId) {
      supabase
        .from('prestations')
        .select('*, prestation_options(*)')
        .eq('id', prestationId)
        .maybeSingle()
        .then(({ data }) => {
          if (!vivant || !data) return;
          setTitre(data.titre);
          setDescription(data.description ?? '');
          setMecanique(data.mecanique as Mecanique);
          setForme(data.forme as FormeTemps);
          setUrgence(data.accepte_urgence);
          setRecurrence(data.accepte_recurrence);
          setRegle(data.regle_prix as ReglePrix);
          setPrix(data.prix_fcfa === null ? '' : String(data.prix_fcfa));
          setPrixMax(data.prix_max_fcfa === null ? '' : String(data.prix_max_fcfa));
          setUnite(data.unite ?? '');
          setDuree(data.duree_minutes === null ? '' : String(data.duree_minutes));
          setActif(data.actif);
          setChamps((data.champs ?? []) as ChampDemande[]);
          const opts = [...data.prestation_options].sort((a, b) => a.ordre - b.ordre);
          setOptions(opts.map((o) => ({ id: o.id, libelle: o.libelle, prix: String(o.prix_fcfa) })));
          setIdsInitiaux(opts.map((o) => o.id));
          setPret(true);
        });
    } else {
      gabaritDuMetier(fiche.category_id).then((g) => {
        if (!vivant) return;
        if (g) {
          setMecanique(g.mecanique);
          // Une forme non proposée ici retombe sur la plus proche.
          setForme(FORMES.some((f) => f.valeur === g.forme) ? g.forme : 'journee');
          setUrgence(g.accepte_urgence);
          // Métier fait de passages réguliers (ménage, cours) : la série est proposée d'office.
          setRecurrence(g.forme === 'recurrence');
          setRegle(g.regle_prix);
          setUnite(g.unite ?? '');
          setDuree(g.duree_minutes ? String(g.duree_minutes) : '');
          setChamps(g.champs);
          setOptions(g.options.map((o) => ({ libelle: o.libelle, prix: String(o.prix_fcfa) })));
        }
        setPret(true);
      });
    }
    return () => {
      vivant = false;
    };
  }, [fiche, prestationId]);

  async function enregistrer() {
    if (!fiche) return;
    setErreur(null);

    const saisie = schemaPrestation.safeParse({
      titre,
      description: description.trim() || undefined,
      mecanique,
      forme,
      accepte_urgence: urgence,
      accepte_recurrence: forme !== 'delai' && recurrence,
      regle_prix: regle,
      prix_fcfa: nombre(prix),
      prix_max_fcfa: regle === 'fourchette' ? nombre(prixMax) : undefined,
      unite: regle === 'unite' ? unite.trim() || undefined : undefined,
      duree_minutes: forme === 'creneau' ? nombre(duree) : undefined,
      actif,
    });
    if (!saisie.success) return setErreur(saisie.error.issues[0].message);

    const optionsValides = [];
    for (const [i, o] of options.entries()) {
      const r = schemaOption.safeParse({ libelle: o.libelle, prix_fcfa: nombre(o.prix) ?? 0 });
      if (!r.success) return setErreur(`Option ${i + 1} : ${r.error.issues[0].message}`);
      optionsValides.push({ id: o.id, ...r.data, ordre: i });
    }

    setEnvoi(true);
    const valeurs = {
      ...saisie.data,
      description: saisie.data.description ?? null,
      prix_fcfa: saisie.data.prix_fcfa ?? null,
      prix_max_fcfa: saisie.data.prix_max_fcfa ?? null,
      unite: saisie.data.unite ?? null,
      duree_minutes: saisie.data.duree_minutes ?? null,
      champs,
    };

    const resultat = prestationId
      ? await supabase.from('prestations').update(valeurs).eq('id', prestationId).select('id').single()
      : await supabase.from('prestations').insert({ ...valeurs, prestataire_id: fiche.id }).select('id').single();

    if (resultat.error || !resultat.data) {
      setEnvoi(false);
      return setErreur(
        resultat.error?.hint === 'trop_de_prestations'
          ? 'Trente prestations au plus par fiche.'
          : 'Prestation non enregistrée. Vérifiez votre connexion, puis réessayez.',
      );
    }
    const id = resultat.data.id;

    // Options : on retire celles qui ont disparu, on met à jour les autres,
    // on crée les nouvelles.
    const gardees = new Set(optionsValides.map((o) => o.id).filter(Boolean));
    const retirees = idsInitiaux.filter((x) => !gardees.has(x));
    const erreurs = await Promise.all([
      retirees.length ? supabase.from('prestation_options').delete().in('id', retirees) : null,
      ...optionsValides.map(({ id: idOption, ...o }) =>
        idOption
          ? supabase.from('prestation_options').update(o).eq('id', idOption)
          : supabase.from('prestation_options').insert({ ...o, prestation_id: id }),
      ),
    ]);
    setEnvoi(false);

    if (erreurs.some((r) => r?.error)) {
      return setErreur('Prestation enregistrée, mais certaines options non. Réessayez.');
    }
    navigation.goBack();
  }

  function supprimer() {
    if (!prestationId) return;
    Alert.alert('Supprimer cette prestation ?', 'Elle disparaîtra de votre fiche. Les demandes déjà reçues sont conservées.', [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Supprimer',
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.from('prestations').delete().eq('id', prestationId);
          if (error) return setErreur('Suppression impossible. Réessayez.');
          navigation.goBack();
        },
      },
    ]);
  }

  if (fiche === undefined || !pret) {
    return (
      <Screen>
        <EnTete titre={prestationId ? 'Prestation' : 'Nouvelle prestation'} />
        <Chargement />
      </Screen>
    );
  }

  return (
    <Screen padded={false}>
      <KeyboardAvoidingView style={styles.plein}>
        <ScrollView contentContainerStyle={styles.contenu} keyboardShouldPersistTaps="handled">
          <EnTete titre={prestationId ? 'Prestation' : 'Nouvelle prestation'} />

          <Champ libelle="Titre" value={titre} onChangeText={setTitre} placeholder="Coupe homme, shooting mariage…" maxLength={80} />
          <Champ
            libelle="Description"
            value={description}
            onChangeText={setDescription}
            placeholder="Ce qui est compris, ce qui ne l’est pas"
            multiline
            maxLength={1000}
          />

          <View style={styles.section}>
            <Typo niveau="headline">Comment le client réserve</Typo>
            <Segment options={MECANIQUES} valeur={mecanique} onChange={setMecanique} />
            <Typo niveau="footnote" ton="secondaire">
              {EXPLICATION_MECANIQUE[mecanique]}
            </Typo>
          </View>

          <View style={styles.section}>
            <Typo niveau="headline">Déroulement</Typo>
            <View style={styles.chips}>
              {FORMES.map((f) => (
                <Chip key={f.valeur} libelle={f.libelle} actif={forme === f.valeur} onPress={() => setForme(f.valeur)} />
              ))}
            </View>
            {forme === 'creneau' ? (
              <Champ
                libelle="Durée du rendez-vous (minutes)"
                value={duree}
                onChangeText={setDuree}
                keyboardType="number-pad"
                placeholder="60"
              />
            ) : null}
            <View style={styles.bascule}>
              <View style={styles.plein}>
                <Typo niveau="body">J’interviens en urgence</Typo>
                <Typo niveau="footnote" ton="secondaire">
                  Vous apparaîtrez aux clients qui cherchent quelqu’un tout de suite.
                </Typo>
              </View>
              <Switch
                value={urgence}
                onValueChange={setUrgence}
                trackColor={{ true: c.laiton, false: c.surfaceAlt }}
                thumbColor={c.texte}
                accessibilityLabel="J’interviens en urgence"
              />
            </View>
            {forme !== 'delai' ? (
              <View style={styles.bascule}>
                <View style={styles.plein}>
                  <Typo niveau="body">Réservable en série</Typo>
                  <Typo niveau="footnote" ton="secondaire">
                    Le client réserve plusieurs dates d’un coup : chaque semaine, toutes les deux semaines ou chaque mois.
                  </Typo>
                </View>
                <Switch
                  value={recurrence}
                  onValueChange={setRecurrence}
                  trackColor={{ true: c.laiton, false: c.surfaceAlt }}
                  thumbColor={c.texte}
                  accessibilityLabel="Réservable en série"
                />
              </View>
            ) : null}
          </View>

          <View style={styles.section}>
            <Typo niveau="headline">Prix</Typo>
            <View style={styles.chips}>
              {REGLES.map((r) => (
                <Chip key={r} libelle={LIBELLES_REGLE[r]} actif={regle === r} onPress={() => setRegle(r)} />
              ))}
            </View>
            <View style={styles.rangee}>
              <View style={styles.plein}>
                <Champ
                  libelle={
                    regle === 'fourchette' ? 'Au plus bas (FCFA)' : regle === 'devis' ? 'À partir de (FCFA), facultatif' : 'Prix (FCFA)'
                  }
                  value={prix}
                  onChangeText={setPrix}
                  keyboardType="number-pad"
                  placeholder="15000"
                />
              </View>
              {regle === 'fourchette' ? (
                <View style={styles.plein}>
                  <Champ libelle="Au plus haut (FCFA)" value={prixMax} onChangeText={setPrixMax} keyboardType="number-pad" placeholder="25000" />
                </View>
              ) : null}
            </View>
            {regle === 'unite' ? (
              <Champ libelle="Par…" value={unite} onChangeText={setUnite} placeholder="personne, article, jour" maxLength={30} />
            ) : null}
          </View>

          <View style={styles.section}>
            <Typo niveau="headline">Options</Typo>
            <Typo niveau="footnote" ton="secondaire">
              Ce que le client peut ajouter : un album, un soin, une livraison.
            </Typo>
            {options.map((o, i) => (
              <View key={o.id ?? `nouvelle-${i}`} style={[styles.option, { backgroundColor: c.surface }]}>
                <View style={styles.optionChamps}>
                  <Champ
                    value={o.libelle}
                    onChangeText={(v) => setOptions((l) => l.map((x, j) => (j === i ? { ...x, libelle: v } : x)))}
                    placeholder="Nom de l’option"
                    maxLength={60}
                  />
                  <Champ
                    value={o.prix}
                    onChangeText={(v) => setOptions((l) => l.map((x, j) => (j === i ? { ...x, prix: v } : x)))}
                    keyboardType="number-pad"
                    placeholder="Prix en FCFA"
                  />
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Retirer l’option ${o.libelle || i + 1}`}
                  hitSlop={10}
                  onPress={() => setOptions((l) => l.filter((_, j) => j !== i))}
                >
                  <Icone nom="close-circle" taille={22} couleur={c.texteTertiaire} />
                </Pressable>
              </View>
            ))}
            {options.length < 15 ? (
              <Button
                label="Ajouter une option"
                variante="discret"
                compact
                onPress={() => setOptions((l) => [...l, { libelle: '', prix: '' }])}
              />
            ) : null}
          </View>

          <View style={[styles.bascule, styles.section]}>
            <View style={styles.plein}>
              <Typo niveau="body">Visible sur ma fiche</Typo>
              <Typo niveau="footnote" ton="secondaire">
                Masquée, elle reste enregistrée mais les clients ne la voient plus.
              </Typo>
            </View>
            <Switch
              value={actif}
              onValueChange={setActif}
              trackColor={{ true: c.laiton, false: c.surfaceAlt }}
              thumbColor={c.texte}
              accessibilityLabel="Visible sur ma fiche"
            />
          </View>

          {erreur ? (
            <Typo niveau="footnote" ton="erreur">
              {erreur}
            </Typo>
          ) : null}

          {prestationId ? <Button label="Supprimer la prestation" variante="destructif" onPress={supprimer} /> : null}
        </ScrollView>

        <View style={[styles.action, { paddingBottom: (clavier || insets.bottom) + spacing.xs, borderTopColor: c.separateur, backgroundColor: c.fond }]}>
          <Button label="Enregistrer" onPress={enregistrer} loading={envoi} />
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  plein: { flex: 1 },
  contenu: { paddingHorizontal: spacing.ecran, paddingBottom: spacing.xxl, gap: spacing.md },
  section: { gap: spacing.xs, marginTop: spacing.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  rangee: { flexDirection: 'row', gap: spacing.sm },
  bascule: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  option: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, borderRadius: radius.carte, padding: spacing.sm },
  optionChamps: { flex: 1, gap: spacing.xs },
  action: { paddingHorizontal: spacing.ecran, paddingTop: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth },
});
