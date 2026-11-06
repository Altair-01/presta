import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Dimensions, StyleSheet, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { assezVisible, echeanceAnnonce, texteAnnonce, VERSION_PRECEDENTE, type AnnonceAffichee } from '@presta/schemas';
import { Typo } from './Typo';
import { Button } from './Button';
import { radius, spacing, useTheme } from '../theme';
import { langue, locale, t } from '../lib/langue';
import { ouvrirTexteJuridique } from '../lib/juridique';

/**
 * Carte d'annonce d'une nouvelle version des textes (06/11/2026), en tête de l'accueil.
 * Notée « présentée » seulement quand elle est réellement vue : application au premier plan,
 * onglet Accueil affiché (les onglets sont montés d'avance, `lazy: false`) et au moins la moitié
 * de la carte dans la fenêtre — mesuré à l'affichage, au retour sur l'onglet ou au premier plan,
 * et à chaque défilement signalé par l'écran (`verification`). « Fermer » la note « fermée ».
 * Ni l'une ni l'autre n'est une acceptation des conditions.
 */
export function AnnonceConditions({
  annonce,
  aPresenter,
  verification,
  onPresentee,
  onFermer,
}: {
  annonce: AnnonceAffichee;
  aPresenter: boolean;
  /** Change quand l'écran défile : la carte revérifie sa place. */
  verification?: number;
  onPresentee: () => void;
  onFermer: () => void;
}) {
  const { c } = useTheme();
  const focus = useIsFocused();
  const [premierPlan, setPremierPlan] = useState(AppState.currentState === 'active');
  const vue = useRef<View>(null);

  useEffect(() => {
    const suivi = AppState.addEventListener('change', (etat) => setPremierPlan(etat === 'active'));
    return () => suivi.remove();
  }, []);

  // État au moment présent, relu au retour de la mesure (asynchrone) : un onglet quitté ou une
  // appli passée en arrière-plan entre-temps ne compte pas comme une présentation.
  const visibleMaintenant = useRef(false);
  visibleMaintenant.current = aPresenter && focus && premierPlan;

  const verifier = useCallback(() => {
    if (!visibleMaintenant.current) return;
    vue.current?.measureInWindow((_x, y, _l, hauteur) => {
      if (!visibleMaintenant.current || AppState.currentState !== 'active') return;
      if (assezVisible(y, hauteur, Dimensions.get('window').height)) onPresentee();
    });
    // Les dépendances relancent la vérification quand l'une des conditions change.
  }, [aPresenter, focus, premierPlan, onPresentee]);

  useEffect(() => {
    verifier();
  }, [verifier, verification]);

  const { titre, corps } = texteAnnonce(annonce, langue());
  // Une date calendaire seulement si le serveur l'a donnée ; sinon le délai (relatif à la première
  // présentation enregistrée), jamais une date supposée.
  const echeance = echeanceAnnonce(annonce);
  const dateEffet =
    echeance.genre === 'date'
      ? new Date(`${echeance.date}T12:00:00`).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' })
      : null;
  return (
    <View
      ref={vue}
      onLayout={verifier}
      accessibilityRole="summary"
      style={[styles.carte, { backgroundColor: c.laitonVoile, borderColor: c.bordure }]}
      testID="annonce-conditions"
    >
      <Typo niveau="headline" accessibilityRole="header">
        {titre}
      </Typo>
      <Typo niveau="subheadline">{corps}</Typo>
      <Typo niveau="subheadline" chiffres style={styles.date}>
        {dateEffet
          ? t('Version {version}, en vigueur pour votre compte le {date}.', { version: annonce.version, date: dateEffet })
          : echeance.genre === 'delai'
            ? echeance.jours > 1
              ? t('Version {version}, en vigueur pour votre compte {jours} jours après la première présentation de cette annonce.', { version: annonce.version, jours: echeance.jours })
              : t('Version {version}, en vigueur pour votre compte {jours} jour après la première présentation de cette annonce.', { version: annonce.version, jours: echeance.jours })
            : t('Version {version} : la date d’entrée en vigueur pour votre compte vous sera communiquée.', { version: annonce.version })}
      </Typo>
      <View style={styles.actions}>
        <Button compact variante="secondaire" label={t('Conditions')} onPress={() => void ouvrirTexteJuridique('conditions')} />
        <Button compact variante="secondaire" label={t('Confidentialité')} onPress={() => void ouvrirTexteJuridique('confidentialite')} />
        <Button compact variante="secondaire" label={t('Détail des cookies')} onPress={() => void ouvrirTexteJuridique('cookies')} />
        <Button compact variante="secondaire" label={t('Mentions légales')} onPress={() => void ouvrirTexteJuridique('mentions-legales')} />
        <Button
          compact
          variante="secondaire"
          label={t('Version précédente : {version}', { version: VERSION_PRECEDENTE })}
          onPress={() => void ouvrirTexteJuridique('conditions', VERSION_PRECEDENTE)}
        />
        <Button compact variante="discret" label={t('Fermer')} onPress={onFermer} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  carte: {
    marginHorizontal: spacing.ecran,
    marginBottom: spacing.md,
    padding: spacing.md,
    borderRadius: radius.carte,
    borderWidth: 1,
    gap: spacing.xs,
  },
  date: { fontWeight: '600' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginTop: spacing.xs },
});
