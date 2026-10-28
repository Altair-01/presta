import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Switch, View } from 'react-native';
import { heureSaisie, messageReport, reportPossible, type PropositionReport } from '@presta/schemas';
import type { Reservation } from '@presta/types';
import { supabase } from '../lib/supabase';
import { heureLue, t } from '../lib/langue';
import { dateCourte } from '../lib/format';
import { radius, spacing, useTheme } from '../theme';
import { Typo } from './Typo';
import { Button } from './Button';
import { Champ } from './Champ';
import { ChoixJour, libelleJour } from './ChoixJour';

/**
 * Report bilatéral (lot P1-3, D5) : proposer un autre créneau, ou répondre à celui de l'autre
 * partie. Rien ne bouge sans accord ; le serveur revérifie le créneau à l'acceptation.
 */
export function Report({ r, uid, onChange }: { r: Reservation; uid?: string; onChange: () => void }) {
  const { c } = useTheme();
  const [enCours, setEnCours] = useState<PropositionReport | null | undefined>(undefined);
  const [ouvert, setOuvert] = useState(false);
  const [choixJour, setChoixJour] = useState(false);
  const [date, setDate] = useState<string | null>(null);
  const [heure, setHeure] = useState('');
  const [suivantes, setSuivantes] = useState(false);
  const [message, setMessage] = useState('');
  const [action, setAction] = useState<{ encours: boolean; erreur?: string }>({ encours: false });

  const charger = useCallback(() => {
    supabase
      .from('reports')
      .select('*')
      .eq('reservation_id', r.id)
      .eq('statut', 'proposee')
      .maybeSingle()
      .then(({ data }) => setEnCours((data ?? null) as PropositionReport | null));
  }, [r.id]);
  useEffect(charger, [charger]);

  async function executer(appel: () => PromiseLike<{ error: { hint?: string } | null }>) {
    setAction({ encours: true });
    const { error } = await appel();
    if (error) return setAction({ encours: false, erreur: t(messageReport(error.hint)) });
    setAction({ encours: false });
    setOuvert(false);
    charger();
    onChange();
  }

  function proposer() {
    const h = r.type_creneau === 'horaire' ? heureSaisie(heure) : null;
    if (!date) return setAction({ encours: false, erreur: t(messageReport('date_invalide')) });
    if (r.type_creneau === 'horaire' && !h) return setAction({ encours: false, erreur: t(messageReport('heure_requise')) });
    void executer(() =>
      supabase.rpc('proposer_report', {
        reservation: r.id,
        nouvelle_date: date,
        nouvelle_heure: h ?? undefined,
        portee: suivantes ? 'suivantes' : 'occurrence',
        message: message.trim() || undefined,
      }),
    );
  }

  if (enCours === undefined) return null;
  const creneau = (jour: string, h: string | null) =>
    h ? `${dateCourte(jour)} · ${heureLue(Number(h.slice(0, 2)) * 60 + Number(h.slice(3, 5)))}` : dateCourte(jour);
  const erreur = action.erreur ? (
    <Typo niveau="footnote" ton="erreur">
      {action.erreur}
    </Typo>
  ) : null;

  if (enCours) {
    const deMoi = enCours.auteur_id === uid;
    return (
      <View style={[styles.bloc, { borderColor: c.laiton, backgroundColor: c.surfaceHaute }]}>
        <Typo niveau="subheadline" style={styles.gras}>
          {t('Report proposé')}
        </Typo>
        <Typo niveau="subheadline" chiffres>
          {t('Du {avant} au {apres}', { avant: creneau(enCours.ancienne_date, enCours.ancienne_heure), apres: creneau(enCours.nouvelle_date, enCours.nouvelle_heure) })}
          {enCours.portee === 'suivantes' ? ` · ${t('avec les dates suivantes')}` : ''}
        </Typo>
        {enCours.message ? (
          <Typo niveau="footnote" ton="secondaire">
            {enCours.message}
          </Typo>
        ) : null}
        {enCours.tardif ? (
          <Typo niveau="footnote" ton="tertiaire">
            {t('Proposé tardivement : moins que le préavis habituel avant la date prévue.')}
          </Typo>
        ) : null}
        {erreur}
        {deMoi ? (
          <View style={styles.ligne}>
            <Typo niveau="footnote" ton="tertiaire" style={styles.plein}>
              {t('En attente de la réponse de l’autre partie.')}
            </Typo>
            <Button variante="discret" compact label={t('Retirer')} loading={action.encours} onPress={() => executer(() => supabase.rpc('retirer_report', { report: enCours.id }))} />
          </View>
        ) : (
          <View style={styles.ligne}>
            <View style={styles.plein}>
              <Button variante="secondaire" compact label={t('Accepter le report')} loading={action.encours} onPress={() => executer(() => supabase.rpc('repondre_report', { report: enCours.id, accepter: true }))} />
            </View>
            <View style={styles.plein}>
              <Button variante="discret" compact label={t('Garder la date prévue')} onPress={() => executer(() => supabase.rpc('repondre_report', { report: enCours.id, accepter: false }))} />
            </View>
          </View>
        )}
      </View>
    );
  }

  if (!reportPossible(r)) return null;
  if (!ouvert) {
    return <Button variante="discret" compact icone="calendar-outline" label={t('Proposer un autre créneau')} onPress={() => setOuvert(true)} />;
  }
  return (
    <View style={[styles.bloc, { borderColor: c.laiton, backgroundColor: c.surfaceHaute }]}>
      <Typo niveau="subheadline" style={styles.gras}>
        {t('Proposer un autre créneau')}
      </Typo>
      <Typo niveau="footnote" ton="tertiaire">
        {t('Rien ne change tant que l’autre partie n’a pas accepté. La durée de la prestation reste la même.')}
      </Typo>
      <Button variante="secondaire" compact icone="calendar-outline" label={date ? libelleJour(date) : t('Nouvelle date')} onPress={() => setChoixJour(true)} />
      {r.type_creneau === 'horaire' ? (
        <Champ libelle={t('Heure de début')} value={heure} onChangeText={setHeure} placeholder="14:30" keyboardType="numbers-and-punctuation" maxLength={5} />
      ) : null}
      {r.serie_id ? (
        <View style={styles.ligne}>
          <Typo niveau="subheadline" style={styles.plein}>
            {t('Décaler aussi les dates suivantes de la série')}
          </Typo>
          <Switch value={suivantes} onValueChange={setSuivantes} trackColor={{ true: c.laiton, false: c.surfaceAlt }} thumbColor={c.texte} accessibilityLabel={t('Décaler aussi les dates suivantes de la série')} />
        </View>
      ) : null}
      <Champ libelle={t('Message')} requis={false} value={message} onChangeText={setMessage} multiline maxLength={500} />
      {erreur}
      <Button variante="secondaire" compact label={t('Envoyer la proposition')} loading={action.encours} onPress={proposer} />
      <Button variante="discret" compact label={t('Annuler')} onPress={() => setOuvert(false)} />
      <ChoixJour visible={choixJour} jour={date} onChoisir={(j) => setDate(j)} onFermer={() => setChoixJour(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  bloc: { borderWidth: 1, borderRadius: radius.carte, padding: spacing.sm, gap: spacing.xs, marginTop: spacing.xs },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  plein: { flex: 1 },
  gras: { fontWeight: '600' },
});
