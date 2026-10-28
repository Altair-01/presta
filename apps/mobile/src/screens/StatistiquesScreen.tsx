import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { bornesPeriode, type Periode } from '@presta/schemas';
import type { MesStatistiques } from '@presta/types';
import { Screen, EnTete, Typo, Segment, Etat, Chargement } from '../components';
import { radius, spacing, useTheme } from '../theme';
import { supabase } from '../lib/supabase';
import { dureeLue, fcfa, langue, t } from '../lib/langue';
import { useMiseEnPage } from '../lib/miseEnPage';

/**
 * Statistiques du prestataire (lot P1-5) : écran secondaire, ouvert depuis « Mon activité ».
 * Calculées en base sur ses seules réservations (`mes_statistiques`) ; une valeur absente se dit.
 */
export function StatistiquesScreen() {
  const { c } = useTheme();
  const { tablette } = useMiseEnPage();
  const [periode, setPeriode] = useState<Periode>('3m');
  const [stats, setStats] = useState<MesStatistiques | null | undefined>(undefined);
  const [echec, setEchec] = useState(false);
  const [essai, setEssai] = useState(0);

  useEffect(() => {
    setStats(undefined);
    setEchec(false);
    supabase
      .rpc('mes_statistiques', bornesPeriode(periode))
      .then(({ data, error }) => (error ? setEchec(true) : setStats((data ?? null) as unknown as MesStatistiques | null)));
  }, [periode, essai]);

  const nd = t('pas encore de donnée');
  const tuiles: [string, string, string | null][] = stats
    ? [
        [t('Demandes reçues'), String(stats.demandes_recues), null],
        [t('Réservations confirmées'), String(stats.confirmees), stats.refusees ? t('{n} refusée(s)', { n: stats.refusees }) : null],
        [t('Taux d’acceptation'), stats.taux_acceptation === null ? nd : `${stats.taux_acceptation} %`, t('confirmées ÷ (confirmées + refusées)')],
        [
          t('Délai de réponse'),
          stats.delai_reponse_minutes === null ? nd : dureeLue(Math.max(1, stats.delai_reponse_minutes)),
          stats.reponses_mesurees ? t('médiane sur {n} réponse(s)', { n: stats.reponses_mesurees }) : null,
        ],
        [t('Prestations terminées'), String(stats.terminees), null],
        [t('Clients récurrents'), String(stats.clients_recurrents), t('au moins deux prestations terminées')],
        [
          t('Avis reçus'),
          String(stats.avis),
          stats.note_moyenne === null ? null : t('note moyenne {note}/5', { note: String(stats.note_moyenne).replace('.', langue() === 'fr' ? ',' : '.') }),
        ],
        [
          t('Montants convenus'),
          stats.montant_convenu_fcfa === null ? nd : fcfa(stats.montant_convenu_fcfa),
          stats.sans_prix_convenu ? t('{n} prestation(s) sans prix convenu', { n: stats.sans_prix_convenu }) : null,
        ],
      ]
    : [];

  return (
    <Screen padded={false} largeur="large">
      <ScrollView contentContainerStyle={styles.contenu}>
        <EnTete titre={t('Mes statistiques')} />
        <Segment
          options={[
            { valeur: '30j', libelle: t('30 jours') },
            { valeur: '3m', libelle: t('3 mois') },
            { valeur: '12m', libelle: t('12 mois') },
          ]}
          valeur={periode}
          onChange={setPeriode}
        />
        {echec ? (
          <Etat
            icone="cloud-offline-outline"
            titre={t('Statistiques indisponibles')}
            explication={t('Vérifiez votre connexion, puis réessayez.')}
            action={{ label: t('Réessayer'), onPress: () => setEssai((n) => n + 1) }}
          />
        ) : stats === undefined ? (
          <Chargement />
        ) : stats === null ? (
          <Typo niveau="subheadline" ton="secondaire">
            {t('Les statistiques concernent les prestataires.')}
          </Typo>
        ) : (
          <>
            <View style={styles.grille}>
              {tuiles.map(([libelle, valeur, detail]) => (
                <View
                  key={libelle}
                  style={[styles.tuile, { width: tablette ? '23.5%' : '48.5%', backgroundColor: c.surface, borderColor: c.bordure }]}
                >
                  <Typo niveau="footnote" ton="secondaire">
                    {libelle}
                  </Typo>
                  {valeur === nd ? (
                    <Typo niveau="subheadline" ton="tertiaire">
                      {valeur}
                    </Typo>
                  ) : (
                    <Typo niveau="title2" chiffres style={styles.gras}>
                      {valeur}
                    </Typo>
                  )}
                  {detail ? (
                    <Typo niveau="caption1" ton="tertiaire">
                      {detail}
                    </Typo>
                  ) : null}
                </View>
              ))}
            </View>
            <Typo niveau="caption1" ton="tertiaire">
              {t('Montants convenus : prix acceptés avec vos clients, pas des sommes encaissées. Aucun paiement ne passe encore par Presta Konnect.')}
            </Typo>
          </>
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  contenu: { paddingHorizontal: spacing.ecran, paddingBottom: spacing.xl, gap: spacing.md },
  grille: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: spacing.sm },
  tuile: { borderWidth: 1, borderRadius: radius.carte, padding: spacing.sm, gap: 2 },
  gras: { fontWeight: '700' },
});
