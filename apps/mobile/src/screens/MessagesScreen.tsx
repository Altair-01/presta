import { useState, type ComponentProps } from 'react';
import { StyleSheet, FlatList, View, Pressable } from 'react-native';
import { FilScreen } from './FilScreen';
import { useMiseEnPage } from '../lib/miseEnPage';

type FilProps = ComponentProps<typeof FilScreen>;
import { Screen, Typo, Etat, Chargement, EnTete } from '../components';
import { useMargeSousTabBar } from '../lib/tabBar';
import { mise, radius, size, spacing, useTheme } from '../theme';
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
  const margeTabBar = useMargeSousTabBar();
  const navigation = useNav();
  const { c } = useTheme();
  const { session } = useSession();
  const { fils, erreur, recharger, plusAnciens } = useFils();
  const uid = session?.user.id;
  // Grand écran : la liste à gauche, la conversation choisie à droite (iPad en
  // paysage, 13 pouces). En dessous, la liste seule, comme sur téléphone.
  const { large } = useMiseEnPage();
  const [choisie, setChoisie] = useState<string | null>(null);
  const active = large ? choisie ?? fils?.[0]?.conversation.id ?? null : null;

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

  const liste = (
      <FlatList
        data={fils ?? []}
        onEndReached={plusAnciens}
        onEndReachedThreshold={0.5}
        keyExtractor={(f) => f.conversation.id}
        contentContainerStyle={[styles.liste, { paddingBottom: margeTabBar }]}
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
          const selectionnee = active === item.conversation.id;
          return (
            <Pressable
              onPress={() =>
                large ? setChoisie(item.conversation.id) : navigation.navigate('Fil', { conversationId: item.conversation.id })
              }
              accessibilityRole="button"
              accessibilityState={large ? { selected: selectionnee } : undefined}
              accessibilityLabel={`${nom}, ${nonLu ? t('{n} non lus, ', { n: item.nonLus }) : ''}${extrait}`}
              style={({ pressed }) => [
                styles.fil,
                large && styles.filPanneau,
                (pressed || selectionnee) && { backgroundColor: c.surface },
              ]}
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
  );

  if (!large) return <Screen padded={false}>{liste}</Screen>;
  return (
    <Screen padded={false} largeur="large">
      <View style={styles.panneaux}>
        <View style={[styles.panneauListe, { borderRightColor: c.separateur }]}>{liste}</View>
        <View style={styles.panneauFil}>
          {active ? (
            // Le fil complet (réservation, devis, clôture, saisie), sans retour : la liste est à côté.
            <FilScreen
              key={active}
              integre
              route={{ key: `fil-${active}`, name: 'Fil', params: { conversationId: active } } as FilProps['route']}
              navigation={navigation as unknown as FilProps['navigation']}
            />
          ) : (
            <Etat
              icone="chatbubbles-outline"
              titre={t('Choisissez une conversation')}
              explication={t('Elle s’ouvre ici, à côté de la liste.')}
            />
          )}
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  liste: { paddingHorizontal: spacing.ecran, flexGrow: 1 },
  panneaux: { flex: 1, flexDirection: 'row' },
  panneauListe: { width: mise.panneau, borderRightWidth: StyleSheet.hairlineWidth },
  panneauFil: { flex: 1 },
  filPanneau: { paddingHorizontal: spacing.xs },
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
