import { useFeuille } from '../lib/miseEnPage';
import { useCallback, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { radius, spacing, useTheme } from "../theme";
import { t } from "../lib/langue";
import {
  envoyerSignalement,
  MOTIFS,
  type CibleSignalement,
} from "../lib/signalement";
import { Typo } from "./Typo";
import { Button } from "./Button";
import { Champ } from "./Champ";
import { Icone } from "./Icone";

/**
 * Feuille « Signaler » : motif, précisions, envoi. `ouvrir(cible, id)` la
 * présente ; l'élément à rendre (`feuille`) se place une fois dans l'écran.
 */
export function useSignalement() {
  const { c } = useTheme();
  const insets = useSafeAreaInsets();
  const presentation = useFeuille(radius.carte);
  const [cible, setCible] = useState<{
    type: CibleSignalement;
    id: string;
  } | null>(null);
  const [motif, setMotif] = useState<string | null>(null);
  const [details, setDetails] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [envoye, setEnvoye] = useState(false);

  const ouvrir = useCallback((type: CibleSignalement, id: string) => {
    setCible({ type, id });
    setMotif(null);
    setDetails("");
    setErreur(null);
    setEnvoye(false);
  }, []);
  const fermer = () => setCible(null);

  async function envoyer() {
    if (!cible) return;
    setEnvoi(true);
    const probleme = await envoyerSignalement(
      cible.type,
      cible.id,
      motif ?? "",
      details,
    );
    setEnvoi(false);
    if (probleme) return setErreur(probleme);
    setEnvoye(true);
  }

  const feuille = (
    <Modal
      visible={cible !== null}
      transparent
      animationType={presentation.animation}
      onRequestClose={fermer}
    >
      {/* La feuille remonte au-dessus du clavier : « Précisions » et « Envoyer » restent visibles. */}
      <KeyboardAvoidingView
        style={styles.plein}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <Pressable
          style={styles.voile}
          onPress={fermer}
          accessibilityLabel={t("Fermer")}
        />
        <View
          style={[
            styles.feuille,
            presentation.style,
            {
              backgroundColor: c.surface,
              paddingBottom: (presentation.tablette ? 0 : insets.bottom) + spacing.md,
            },
          ]}
        >
          {envoye ? (
            <View style={styles.pile}>
              <Typo niveau="title3">{t("Merci")}</Typo>
              <Typo niveau="body" ton="secondaire">
                {t("L’équipe Presta Konnect va examiner votre signalement.")}
              </Typo>
              <Button
                variante="secondaire"
                label={t("Fermer")}
                onPress={fermer}
              />
            </View>
          ) : (
            <View style={styles.pile}>
              <Typo niveau="title3">{t("Signaler")}</Typo>
              <Typo niveau="footnote" ton="secondaire">
                {t("Pourquoi signalez-vous cet élément ?")}
              </Typo>
              {MOTIFS.map((m) => (
                <Pressable
                  key={m.cle}
                  onPress={() => setMotif(m.cle)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: motif === m.cle }}
                  style={[
                    styles.motif,
                    { borderColor: motif === m.cle ? c.laiton : c.bordure },
                  ]}
                >
                  <Icone
                    nom={
                      motif === m.cle ? "radio-button-on" : "radio-button-off"
                    }
                    taille={20}
                    couleur={motif === m.cle ? c.laiton : c.texteTertiaire}
                  />
                  <Typo niveau="body">{m.libelle()}</Typo>
                </Pressable>
              ))}
              <Champ
                libelle={t("Précisions (facultatif)")}
                value={details}
                onChangeText={setDetails}
                multiline
                maxLength={2000}
              />
              {erreur ? (
                <Typo niveau="footnote" ton="erreur">
                  {erreur}
                </Typo>
              ) : null}
              <Button label={t("Envoyer")} loading={envoi} onPress={envoyer} />
            </View>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );

  return { ouvrir, feuille };
}

const styles = StyleSheet.create({
  plein: { flex: 1 },
  // Le voile couvre tout l'écran, derrière la feuille (sur tablette, de part et d'autre d'elle aussi).
  voile: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: "rgba(5,7,24,0.6)" },
  // Tablette : une feuille de la largeur d'un téléphone, centrée (sans effet sur iPhone, plus étroit).
  feuille: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    marginTop: 'auto',
    borderTopLeftRadius: radius.carte,
    borderTopRightRadius: radius.carte,
    padding: spacing.md,
  },
  pile: { gap: spacing.sm },
  motif: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.champ,
    padding: spacing.sm,
  },
});
