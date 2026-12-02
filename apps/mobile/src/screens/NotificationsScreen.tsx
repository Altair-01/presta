import { StyleSheet, FlatList, View, Pressable } from 'react-native';
import type { TypeNotification } from '@presta/types';
import { Screen, Typo, Etat, Chargement, EnTete, BoutonIcone, Button } from '../components';
import { radius, spacing, useTheme, type Palette } from '../theme';
import { useNotifications } from '../lib/notifications';
import { momentRelatif } from '../lib/format';
import { useNav } from '../navigation/hooks';
import { t } from '../lib/langue';
import { ouvrirTexteJuridique } from '../lib/juridique';

const accents: Record<TypeNotification, (c: Palette) => string> = {
  nouvelle_demande: (c) => c.info,
  reservation_confirmee: (c) => c.succes,
  reservation_refusee: (c) => c.erreur,
  demande_sans_reponse: (c) => c.avertissement,
  prestation_terminee: (c) => c.laiton,
  reservation_annulee: (c) => c.erreur,
  litige: (c) => c.avertissement,
  rappel: (c) => c.laiton,
  prestation_declaree: (c) => c.info,
  validation_rappel: (c) => c.avertissement,
  securite: (c) => c.avertissement,
  report: (c) => c.laiton,
  demande_expiree: (c) => c.texteSecondaire,
  annonce: (c) => c.laiton,
};
// Un type ajouté plus tard côté serveur ne doit pas faire tomber l'écran.
const accent = (type: string, c: Palette) => (accents[type as TypeNotification] ?? ((p: Palette) => p.info))(c);

export function NotificationsScreen() {
  const navigation = useNav();
  const { c } = useTheme();
  // Une notification est lue quand on la touche : les autres gardent leur
  // pastille (retour du 06/10/2026 — ouvrir l'écran lisait tout, et la
  // pastille des autres disparaissait au retour).
  const { notifications, nonLues, marquerLue, toutMarquerLu } = useNotifications();

  return (
    <Screen padded={false}>
      <FlatList
        data={notifications ?? []}
        keyExtractor={(n) => n.id}
        contentContainerStyle={styles.liste}
        ItemSeparatorComponent={() => <View style={{ height: spacing.xs }} />}
        ListHeaderComponent={
          <View>
            <EnTete
              titre={t('Notifications')}
              droite={
                <BoutonIcone
                  icone="settings-outline"
                  libelle={t('Régler les notifications')}
                  onPress={() => navigation.navigate('ReglagesNotifications')}
                />
              }
            />
            {nonLues > 0 ? (
              <View style={styles.toutLire}>
                <Button variante="discret" label={t('Tout marquer comme lu')} onPress={() => void toutMarquerLu()} />
              </View>
            ) : null}
          </View>
        }
        ListEmptyComponent={
          notifications === null ? (
            <Chargement />
          ) : (
            <Etat
              icone="notifications-outline"
              titre={t('Rien de nouveau')}
              explication={t('Confirmations, refus et relances de vos réservations apparaîtront ici.')}
            />
          )
        }
        renderItem={({ item }) => {
          const nouvelle = item.lue_le === null;
          return (
            <Pressable
              // Sans écran où mener, la toucher suffit à la lire.
              onPress={() => {
                if (nouvelle) void marquerLue(item.id);
                // Annonce d'une version des textes : elle ouvre les conditions (rien n'est accepté).
                if (item.type === 'annonce') return void ouvrirTexteJuridique('conditions');
                if (!item.reservation_id) return;
                if (item.type === 'prestation_terminee') navigation.navigate('Avis', { reservationId: item.reservation_id });
                else if (item.type === 'litige') navigation.navigate('Litige', { reservationId: item.reservation_id });
                else navigation.navigate('Fil', { reservationId: item.reservation_id });
              }}
              accessibilityRole="button"
              accessibilityLabel={`${nouvelle ? t('Nouveau. ') : ''}${t(item.titre)}. ${item.corps}`}
              style={({ pressed }) => [
                styles.carte,
                { backgroundColor: pressed ? c.surfaceAlt : c.surface },
              ]}
            >
              <View style={[styles.accent, { backgroundColor: accent(item.type, c) }]} />
              <View style={styles.corps}>
                <View style={styles.ligne}>
                  <Typo niveau="headline" style={styles.titre}>
                    {/* Titres fixes écrits par le serveur, traduits ici. */}
                    {t(item.titre)}
                  </Typo>
                  <Typo niveau="footnote" ton="tertiaire">
                    {momentRelatif(item.created_at)}
                  </Typo>
                </View>
                <Typo niveau="subheadline" ton="secondaire">
                  {item.corps}
                </Typo>
              </View>
              {nouvelle ? (
                <View style={[styles.point, { backgroundColor: c.cta }]} accessibilityElementsHidden />
              ) : null}
            </Pressable>
          );
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  liste: { paddingHorizontal: spacing.ecran, paddingBottom: spacing.xl, flexGrow: 1 },
  toutLire: { alignItems: 'flex-end', marginBottom: spacing.xs },
  carte: {
    flexDirection: 'row',
    gap: spacing.sm,
    borderRadius: radius.carte,
    padding: spacing.md,
    alignItems: 'flex-start',
  },
  accent: { width: 4, alignSelf: 'stretch', borderRadius: 2 },
  corps: { flex: 1, gap: spacing.xxs },
  ligne: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.xs },
  titre: { flex: 1 },
  point: { width: 9, height: 9, borderRadius: 5, marginTop: 6 },
});
