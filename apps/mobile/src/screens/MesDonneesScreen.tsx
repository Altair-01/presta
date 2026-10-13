import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';
import { Screen, Typo, Button, EnTete, Chargement } from '../components';
import { radius, spacing, useTheme } from '../theme';
import { demanderMesDonnees, useMesDemandesDonnees } from '../lib/profil';
import { dateCourte } from '../lib/format';
import { t } from '../lib/langue';

type TypeDemande = 'acces' | 'export' | 'rectification' | 'opposition';

const TYPES: { type: TypeDemande; titre: string; detail: string }[] = [
  { type: 'export', titre: 'Recevoir une copie de mes données', detail: 'Compte, profil, réservations, avis et messages, dans un fichier lisible.' },
  { type: 'acces', titre: 'Savoir ce que vous gardez sur moi', detail: 'La liste des données, leur usage et leur durée de conservation.' },
  { type: 'rectification', titre: 'Faire corriger une donnée', detail: 'Ce que vous ne pouvez pas modifier vous-même dans l’application.' },
  { type: 'opposition', titre: 'M’opposer à un traitement', detail: 'L’équipe vous répond sur ce qui peut cesser et ce que la loi impose de garder.' },
];

const STATUTS: Record<string, string> = {
  recue: 'Reçue',
  en_cours: 'En cours',
  traitee: 'Traitée',
  refusee: 'Refusée',
};

/**
 * Exercer ses droits sur ses données : la demande part à l'équipe (file « Données personnelles »
 * de l'administration), qui y répond avant l'échéance affichée. Une seule demande ouverte par type.
 */
export function MesDonneesScreen() {
  const { c } = useTheme();
  const { demandes, recharger } = useMesDemandesDonnees();
  const [envoi, setEnvoi] = useState<TypeDemande | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  async function demander(type: TypeDemande) {
    setErreur(null);
    setEnvoi(type);
    const probleme = await demanderMesDonnees(type);
    setEnvoi(null);
    if (probleme) return setErreur(probleme);
    recharger();
    Alert.alert(t('Demande envoyée'), t('L’équipe vous répond par e-mail avant l’échéance indiquée.'));
  }

  const ouverte = (type: TypeDemande) => demandes?.some((d) => d.type === type && (d.statut === 'recue' || d.statut === 'en_cours'));

  return (
    <Screen scroll>
      <EnTete titre={t('Mes données')} sousTitre={t('Vos droits sur les données que Presta Konnect garde à votre sujet.')} />

      {TYPES.map(({ type, titre, detail }) => (
        <View key={type} style={[styles.bloc, { backgroundColor: c.surface }]}>
          <Typo niveau="headline">{t(titre)}</Typo>
          <Typo niveau="subheadline" ton="secondaire">
            {t(detail)}
          </Typo>
          <Button
            compact
            variante="secondaire"
            label={ouverte(type) ? t('Demande en cours') : t('Demander')}
            disabled={!demandes || ouverte(type) || envoi !== null}
            loading={envoi === type}
            onPress={() => demander(type)}
          />
        </View>
      ))}
      {erreur ? (
        <Typo niveau="footnote" ton="erreur" accessibilityRole="alert">
          {erreur}
        </Typo>
      ) : null}

      <View style={styles.groupe}>
        <Typo niveau="footnote" ton="secondaire">
          {t('MES DEMANDES')}
        </Typo>
        {demandes === null ? (
          <Chargement />
        ) : demandes.length === 0 ? (
          <Typo niveau="subheadline" ton="tertiaire">
            {t('Aucune demande pour l’instant.')}
          </Typo>
        ) : (
          demandes.map((d) => (
            <View key={d.id} style={[styles.bloc, { backgroundColor: c.surface }]}>
              <Typo niveau="body">{t(TYPES.find((x) => x.type === d.type)?.titre ?? d.type)}</Typo>
              <Typo niveau="footnote" ton="secondaire" chiffres>
                {t(STATUTS[d.statut] ?? d.statut)} · {t('envoyée le {date}', { date: dateCourte(d.creee_le) })}
                {d.statut === 'recue' || d.statut === 'en_cours' ? ` · ${t('réponse avant le {date}', { date: dateCourte(d.echeance) })}` : ''}
              </Typo>
              {d.reponse ? <Typo niveau="subheadline">{d.reponse}</Typo> : null}
            </View>
          ))
        )}
      </View>

      <Typo niveau="footnote" ton="tertiaire">
        {t('Pour effacer votre compte, passez par Réglages → Supprimer mon compte : c’est immédiat.')}
      </Typo>
    </Screen>
  );
}

const styles = StyleSheet.create({
  bloc: { borderRadius: radius.carte, padding: spacing.md, gap: spacing.xs },
  groupe: { gap: spacing.xs, marginTop: spacing.sm },
});
