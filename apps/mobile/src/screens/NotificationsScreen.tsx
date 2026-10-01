import { useEffect, useRef, useState } from 'react';
import { StyleSheet, FlatList, View, Pressable } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import type { TypeNotification } from '@presta/types';
import { Screen, Typo, Etat, Chargement, EnTete, BoutonIcone } from '../components';
import { radius, spacing, useTheme, type Palette } from '../theme';
import { useNotifications } from '../lib/notifications';
import { momentRelatif } from '../lib/format';
import { useNav } from '../navigation/hooks';
import { t } from '../lib/langue';

const accents: Record<TypeNotification, (c: Palette) => string> = {
  nouvelle_demande: (c) => c.info,
  reservation_confirmee: (c) => c.succes,
  reservation_refusee: (c) => c.erreur,
  demande_sans_reponse: (c) => c.avertissement,
  prestation_terminee: (c) => c.laiton,
  reservation_annulee: (c) => c.erreur,
  litige: (c) => c.avertissement,
  rappel: (c) => c.laiton,
};
// Un type ajouté plus tard côté serveur ne doit pas faire tomber l'écran.
const accent = (type: string, c: Palette) => (accents[type as TypeNotification] ?? ((p: Palette) => p.info))(c);

export function NotificationsScreen() {
  const navigation = useNav();
  const { c } = useTheme();
  const { notifications, toutMarquerLu } = useNotifications();
  const visible = useIsFocused();
  // Ouvrir l'écran vaut lecture : tout passe en « lu » (la cloche s'éteint),
  // mais ce qui était nouveau reste signalé tant qu'on reste sur l'écran.
  const [nouvelles, setNouvelles] = useState<Set<string>>(() => new Set());
  // Une seule demande par notification, même si l'écriture échoue (hors ligne).
  const demandees = useRef(new Set<string>());
  useEffect(() => {
    if (!visible) {
      demandees.current.clear();
      setNouvelles(new Set());
      return;
    }
    const nonLues = (notifications ?? []).filter((n) => n.lue_le === null && !demandees.current.has(n.id)).map((n) => n.id);
    if (!nonLues.length) return;
    nonLues.forEach((id) => demandees.current.add(id));
    setNouvelles((avant) => new Set([...avant, ...nonLues]));
    void toutMarquerLu();
  }, [visible, notifications, toutMarquerLu]);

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
          const nouvelle = item.lue_le === null || nouvelles.has(item.id);
          return (
            <Pressable
              disabled={!item.reservation_id}
              onPress={() =>
                item.reservation_id &&
                (item.type === 'prestation_terminee'
                  ? navigation.navigate('Avis', { reservationId: item.reservation_id })
                  : item.type === 'litige'
                    ? navigation.navigate('Litige', { reservationId: item.reservation_id })
                    : navigation.navigate('Fil', { reservationId: item.reservation_id }))
              }
              accessibilityRole={item.reservation_id ? 'button' : undefined}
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
