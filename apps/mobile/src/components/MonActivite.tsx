import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import type { BlocActivite, LigneActivite, MonActivite as Activite } from '@presta/types';
import { radius, spacing, useTheme } from '../theme';
import { resumeCreneau } from '../lib/reservations';
import { fcfa, t, tc } from '../lib/langue';
import { useMiseEnPage } from '../lib/miseEnPage';
import { Typo } from './Typo';
import { Icone, type NomIcone } from './Icone';
import { Button } from './Button';
import { useMargeSousTabBar } from '../lib/tabBar';
import { Etat, Chargement } from './Etat';

type Props = {
  activite: Activite | undefined;
  erreur: boolean;
  onRecharger: () => void;
  onOuvrir: (reservationId: string) => void;
  onDisponibilites: () => void;
  onStatistiques: () => void;
  onToutes: () => void;
};

/** Une ligne : le client, ce qu'il demande, quand ; toucher ouvre la réservation (son fil). */
function Ligne({ l, detail, onOuvrir }: { l: LigneActivite; detail?: string | null; onOuvrir: (id: string) => void }) {
  const { c } = useTheme();
  return (
    <Pressable
      onPress={() => onOuvrir(l.id)}
      accessibilityRole="button"
      style={({ pressed }) => [styles.ligne, { backgroundColor: pressed ? c.surfaceAlt : 'transparent' }]}
    >
      <View style={styles.plein}>
        <Typo niveau="subheadline" style={styles.gras} numberOfLines={1}>
          {l.client}
        </Typo>
        <Typo niveau="footnote" ton="secondaire">
          {[l.urgence ? t('Dès que possible') : resumeCreneau(l), l.prestation_titre ? tc(l.prestation_titre) : null]
            .filter(Boolean)
            .join(' · ')}
        </Typo>
        {detail ? (
          <Typo niveau="footnote" ton="tertiaire">
            {detail}
          </Typo>
        ) : null}
      </View>
      <Icone nom="chevron-forward" taille={16} couleur={c.texteTertiaire} />
    </Pressable>
  );
}

function Bloc({
  titre,
  icone,
  bloc,
  vide,
  detail,
  onOuvrir,
  mis,
}: {
  titre: string;
  icone: NomIcone;
  bloc: BlocActivite;
  vide?: string;
  detail?: (l: LigneActivite) => string | null;
  onOuvrir: (id: string) => void;
  mis?: boolean;
}) {
  const { c } = useTheme();
  if (!bloc.nombre && !vide) return null;
  return (
    <View style={[styles.bloc, { backgroundColor: c.surface, borderColor: mis ? c.accent : c.bordure }]}>
      <View style={styles.entete}>
        <Icone nom={icone} taille={18} couleur={mis ? c.accent : c.laitonTexte} />
        <Typo niveau="headline" style={styles.plein} accessibilityRole="header">
          {titre}
        </Typo>
        {bloc.nombre ? (
          <Typo niveau="subheadline" chiffres style={styles.gras}>
            {bloc.nombre}
          </Typo>
        ) : null}
      </View>
      {bloc.nombre ? (
        <View>
          {bloc.elements.map((l) => (
            <Ligne key={l.id + (l.litige_id ?? '')} l={l} detail={detail?.(l)} onOuvrir={onOuvrir} />
          ))}
          {bloc.nombre > bloc.elements.length ? (
            <Typo niveau="footnote" ton="tertiaire">
              {t('et {n} de plus dans vos réservations', { n: bloc.nombre - bloc.elements.length })}
            </Typo>
          ) : null}
        </View>
      ) : (
        <Typo niveau="footnote" ton="tertiaire">
          {vide}
        </Typo>
      )}
    </View>
  );
}

/** Échéance lisible, heure de Dakar (= UTC). */
function echeance(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) + ' ' + `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
}

/**
 * « Mon activité » (lot P1-2, décision D6) : le centre opérationnel du prestataire, en tête de
 * l'espace Réservations. Ce qui demande une action d'abord ; sur tablette, deux colonnes (l'action
 * à gauche, l'agenda à droite) plutôt qu'une liste étirée.
 */
export function MonActivite({ activite, erreur, onRecharger, onOuvrir, onDisponibilites, onStatistiques, onToutes }: Props) {
  const margeTabBar = useMargeSousTabBar();
  // Deux colonnes dès la tablette (iPad en portrait compris) : une liste étirée ne se lit pas.
  const { tablette } = useMiseEnPage();
  if (erreur) {
    return (
      <Etat
        icone="cloud-offline-outline"
        titre={t('Activité indisponible')}
        explication={t('Vérifiez votre connexion, puis réessayez.')}
        action={{ label: t('Réessayer'), onPress: onRecharger }}
      />
    );
  }
  if (!activite) return <Chargement differe />;

  const rienAFaire =
    !activite.a_repondre.nombre && !activite.devis.nombre && !activite.clotures.nombre && !activite.litiges.nombre;

  const actions = (
    <>
      <Bloc
        titre={t('À répondre')}
        icone="mail-unread-outline"
        bloc={activite.a_repondre}
        mis={activite.a_repondre.nombre > 0}
        vide={t('Aucune demande en attente de votre réponse.')}
        detail={(l) =>
          l.signalee_sans_reponse_le
            ? t('Délai dépassé · le client attend toujours')
            : l.reponse_attendue_avant
              ? t('Avant le {date}', { date: echeance(l.reponse_attendue_avant) })
              : null
        }
        onOuvrir={onOuvrir}
      />
      <Bloc
        titre={t('Clôtures')}
        icone="flag-outline"
        bloc={activite.clotures}
        detail={(l) =>
          l.etat_prestation === 'declaree_terminee'
            ? t('Déclarée terminée · en attente du client')
            : t('À déclarer terminée une fois réalisée')
        }
        onOuvrir={onOuvrir}
      />
      <Bloc
        titre={t('Litiges')}
        icone="alert-circle-outline"
        bloc={activite.litiges}
        detail={() => t('L’équipe Presta Konnect examine le dossier')}
        onOuvrir={onOuvrir}
      />
      <Bloc
        titre={t('Devis envoyés')}
        icone="document-text-outline"
        bloc={activite.devis}
        detail={(l) =>
          l.total_fcfa && l.valable_jusqu_au
            ? t('{prix} · valable jusqu’au {date}', { prix: fcfa(l.total_fcfa), date: echeance(l.valable_jusqu_au) })
            : null
        }
        onOuvrir={onOuvrir}
      />
    </>
  );
  const agenda = (
    <>
      <Bloc
        titre={t('Aujourd’hui')}
        icone="today-outline"
        bloc={activite.aujourdhui}
        vide={t('Aucune prestation prévue aujourd’hui.')}
        onOuvrir={onOuvrir}
      />
      <Bloc titre={t('Prochains rendez-vous')} icone="calendar-outline" bloc={activite.a_venir} vide={t('Rien de prévu dans les 7 prochains jours.')} onOuvrir={onOuvrir} />
      <View style={styles.raccourcis}>
        <Button variante="secondaire" compact icone="time-outline" label={t('Mes disponibilités')} onPress={onDisponibilites} />
        <Button variante="secondaire" compact icone="stats-chart-outline" label={t('Mes statistiques')} onPress={onStatistiques} />
        <Button variante="discret" compact icone="list-outline" label={t('Toutes mes réservations')} onPress={onToutes} />
      </View>
    </>
  );

  return (
    <ScrollView contentContainerStyle={[styles.contenu, { paddingBottom: margeTabBar }]} showsVerticalScrollIndicator={false}>
      {rienAFaire ? (
        <Typo niveau="subheadline" ton="secondaire">
          {t('Rien ne vous attend : tout est à jour.')}
        </Typo>
      ) : null}
      {tablette ? (
        <View style={styles.colonnes}>
          <View style={styles.colonne}>{actions}</View>
          <View style={styles.colonne}>{agenda}</View>
        </View>
      ) : (
        <View style={styles.colonne}>
          {actions}
          {agenda}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  // La tab bar flotte par-dessus : le bas du contenu passe au-dessus d'elle.
  contenu: { gap: spacing.md },
  colonnes: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  colonne: { flex: 1, gap: spacing.md },
  bloc: { borderRadius: radius.carte, borderWidth: 1, padding: spacing.md, gap: spacing.xs },
  entete: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minHeight: 44, paddingVertical: spacing.xxs, borderRadius: radius.champ },
  plein: { flex: 1 },
  gras: { fontWeight: '600' },
  raccourcis: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
});
