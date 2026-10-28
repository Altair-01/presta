import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { auteurEvenement, empreinteCourte, estTacite, libelleEvenement, type EvenementHistorique } from '@presta/schemas';
import { supabase } from '../lib/supabase';
import { fcfa, locale, t } from '../lib/langue';
import { dateCourte } from '../lib/format';
import { spacing, useTheme } from '../theme';
import { Typo } from './Typo';
import { Icone } from './Icone';
import { Button } from './Button';

/**
 * Historique certifié d'une réservation (lot P1-1) : chaque étape enregistrée par le serveur,
 * chaînée à la précédente par son empreinte. Chargé à l'ouverture ; lisible par les deux parties
 * (`historique_reservation_page`), sans IP, navigateur ni identité.
 */
export function Historique({ reservationId, avantChangement }: { reservationId: string; avantChangement?: () => void }) {
  const { c } = useTheme();
  const [ouvert, setOuvert] = useState(false);
  const [etapes, setEtapes] = useState<EvenementHistorique[] | null>(null);
  const [suivant, setSuivant] = useState<number | null>(null);
  const [echec, setEchec] = useState(false);

  // Par pages de 50, dans l'ordre de la chaîne (revue du 28/10/2026, PK-16). Chaque changement de
  // hauteur est annoncé (un fil de messages ne doit pas sauter en bas).
  async function charger(apres = 0) {
    setEchec(false);
    const { data, error } = await supabase.rpc('historique_reservation_page', { reservation: reservationId, apres, limite: 50 });
    avantChangement?.();
    if (error) return setEchec(true);
    const page = data as { evenements: EvenementHistorique[]; suivant: number | null };
    setEtapes((avant) => [...(apres ? avant ?? [] : []), ...page.evenements]);
    setSuivant(page.suivant);
  }

  function basculer() {
    if (!ouvert && !etapes) void charger();
    avantChangement?.();
    setOuvert(!ouvert);
  }

  return (
    <View style={styles.bloc}>
      <Pressable
        onPress={basculer}
        accessibilityRole="button"
        accessibilityState={{ expanded: ouvert }}
        style={styles.entete}
        hitSlop={4}
      >
        <Typo niveau="subheadline" couleur={c.lien} style={styles.gras}>
          {t('Historique de la réservation')}
        </Typo>
        <Icone nom={ouvert ? 'chevron-up' : 'chevron-down'} taille={16} couleur={c.lien} />
      </Pressable>
      {!ouvert ? null : echec ? (
        <View style={styles.pile}>
          <Typo niveau="footnote" ton="erreur">
            {t('Historique indisponible. Vérifiez votre connexion, puis réessayez.')}
          </Typo>
          <Button variante="discret" compact label={t('Réessayer')} onPress={() => void charger(etapes ? (suivant ?? 0) : 0)} />
        </View>
      ) : etapes === null ? (
        <Typo niveau="footnote" ton="tertiaire">
          {t('Chargement…')}
        </Typo>
      ) : etapes.length === 0 ? (
        <Typo niveau="footnote" ton="tertiaire">
          {t('Aucune étape enregistrée pour l’instant.')}
        </Typo>
      ) : (
        <View style={styles.pile}>
          <View style={[styles.frise, { borderLeftColor: c.bordure }]}>
            {etapes.map((e) => {
              const auteur = auteurEvenement(e.role);
              return (
                <View key={e.rang} style={styles.etape} accessible>
                  <View style={[styles.point, { backgroundColor: c.accent }]} />
                  <Typo niveau="subheadline">
                    <Typo niveau="subheadline" style={styles.gras}>
                      {t(libelleEvenement(e.type))}
                    </Typo>
                    {e.details?.total_fcfa ? ` · ${fcfa(e.details.total_fcfa)}` : ''}
                    {e.details?.nouvelle_date ? ` · ${t('au {date}', { date: dateCourte(e.details.nouvelle_date) })}` : ''}
                    {estTacite(e) ? ` · ${t('sans réponse avant l’échéance')}` : auteur ? ` ${t(auteur)}` : ''}
                  </Typo>
                  <Typo niveau="caption1" ton="tertiaire" chiffres>
                    {new Date(e.le).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
                    {` · ${t('empreinte')} ${empreinteCourte(e.hash)}`}
                  </Typo>
                </View>
              );
            })}
          </View>
          {suivant !== null ? (
            <Button variante="discret" compact label={t('Afficher les étapes suivantes')} onPress={() => void charger(suivant)} />
          ) : null}
          <Typo niveau="caption1" ton="tertiaire">
            {t('Chaque étape est enregistrée par le serveur et liée à la précédente par son empreinte : une modification serait détectée.')}
          </Typo>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  bloc: { gap: spacing.xs, marginTop: spacing.xs },
  entete: { flexDirection: 'row', alignItems: 'center', gap: spacing.xxs, minHeight: 44 },
  gras: { fontWeight: '600' },
  pile: { gap: spacing.xs },
  frise: { borderLeftWidth: 2, paddingLeft: spacing.md, gap: spacing.sm, marginLeft: 4 },
  etape: { gap: 2 },
  point: { position: 'absolute', left: -spacing.md - 6, top: 6, width: 10, height: 10, borderRadius: 5 },
});
