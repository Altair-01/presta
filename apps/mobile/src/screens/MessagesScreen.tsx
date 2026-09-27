import { StyleSheet, FlatList, View, Pressable } from 'react-native';
import { Screen, Typo, Etat, Chargement, EnTete } from '../components';
import { radius, size, spacing, useTheme } from '../theme';
import { useSession } from '../lib/useSession';
import { useFils, interlocuteur, texteMessage } from '../lib/messagerie';
import { initiales, momentRelatif } from '../lib/format';
import { natureDemande, momentDemande } from '../lib/reservations';
import { resumeMedia } from '../lib/pieceJointe';
import { useNav } from '../navigation/hooks';
import { t } from '../lib/langue';

export function Avatar({ nom }: { nom: string }) {
  const { c } = useTheme();
  return (
    <View style={[styles.avatar, { backgroundColor: c.surfaceHaute }]}>
      <Typo niveau="subheadline" ton="laiton" style={{ fontWeight: '600' }}>
        {initiales(nom)}
      </Typo>
    </View>
  );
}

/** Onglet Messages : un fil par réservation, le plus récemment actif en tête. */
export function MessagesScreen() {
  const navigation = useNav();
  const { c } = useTheme();
  const { session } = useSession();
  const { fils, erreur, recharger, plusAnciens } = useFils();
  const uid = session?.user.id;

  if (!session) {
    return (
      <Screen sousTabBar>
        <EnTete racine titre={t('Messages')} />
        <Etat
          icone="chatbubbles-outline"
          titre={t('Échangez avec les prestataires')}
          explication={t('Chaque demande de réservation ouvre une conversation avec le prestataire.')}
          action={{ label: t('Se connecter'), onPress: () => navigation.navigate('Auth') }}
        />
      </Screen>
    );
  }

  return (
    <Screen padded={false}>
      <FlatList
        data={fils ?? []}
        onEndReached={plusAnciens}
        onEndReachedThreshold={0.5}
        keyExtractor={(f) => f.conversation.id}
        contentContainerStyle={styles.liste}
        ItemSeparatorComponent={() => (
          <View style={[styles.separateur, { backgroundColor: c.separateur }]} />
        )}
        ListHeaderComponent={<EnTete racine titre={t('Messages')} />}
        ListEmptyComponent={
          erreur ? (
            <Etat
              icone="cloud-offline-outline"
              titre={t('Messages indisponibles')}
              explication={t('Vérifiez votre connexion, puis réessayez.')}
              action={{ label: t('Réessayer'), onPress: recharger }}
            />
          ) : fils === null ? (
            <Chargement />
          ) : (
            <Etat
              icone="chatbubbles-outline"
              titre={t('Aucune conversation')}
              explication={t('La conversation avec un prestataire démarre avec votre demande de réservation.')}
            />
          )
        }
        renderItem={({ item }) => {
          const nom = interlocuteur(item.conversation, uid);
          const nonLu = item.nonLus > 0;
          const prefixe = item.dernier?.auteur_id === uid ? t('Vous : ') : '';
          const extrait =
            item.dernier.type === 'demande' && item.reservation
              ? `${natureDemande(item.reservation)} · ${momentDemande(item.reservation)}`
              : item.dernier.type === 'proposition'
                ? `${prefixe}${texteMessage(item.dernier.contenu.split('\n')[0])}`
              : item.dernier.type === 'media'
                ? `${prefixe}${resumeMedia(item.dernier.media_type)}`
                : `${prefixe}${texteMessage(item.dernier.contenu)}`;
          return (
            <Pressable
              onPress={() => navigation.navigate('Fil', { conversationId: item.conversation.id })}
              accessibilityRole="button"
              accessibilityLabel={`${nom}, ${nonLu ? t('{n} non lus, ', { n: item.nonLus }) : ''}${extrait}`}
              style={({ pressed }) => [styles.fil, pressed && { backgroundColor: c.surface }]}
            >
              <Avatar nom={nom} />
              <View style={styles.texte}>
                <View style={styles.ligne}>
                  <Typo niveau="headline" style={styles.nom} numberOfLines={1}>
                    {nom}
                  </Typo>
                  <Typo niveau="footnote" ton={nonLu ? 'primaire' : 'tertiaire'} chiffres>
                    {momentRelatif(item.dernier.created_at)}
                  </Typo>
                </View>
                <View style={styles.ligne}>
                  <Typo
                    niveau="subheadline"
                    ton={nonLu ? 'primaire' : 'secondaire'}
                    style={styles.nom}
                    numberOfLines={2}
                  >
                    {extrait}
                  </Typo>
                  {nonLu ? (
                    <View style={[styles.compteur, { backgroundColor: c.laiton }]}>
                      <Typo niveau="caption2" couleur={c.surLaiton} chiffres>
                        {item.nonLus}
                      </Typo>
                    </View>
                  ) : null}
                </View>
              </View>
            </Pressable>
          );
        }}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  liste: { paddingHorizontal: spacing.ecran, paddingBottom: size.sousTabBar, flexGrow: 1 },
  fil: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderRadius: radius.champ,
    minHeight: size.cible,
  },
  avatar: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  texte: { flex: 1, gap: 2 },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  nom: { flex: 1 },
  compteur: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  separateur: { height: StyleSheet.hairlineWidth, marginLeft: 60 },
});
