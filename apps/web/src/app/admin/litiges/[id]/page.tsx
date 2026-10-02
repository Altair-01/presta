'use client';
import { use, useState } from 'react';
import Link from 'next/link';
import { messageLitige, remboursementPropose } from '@presta/schemas';
import { useOutils } from '@/components/Langue';
import { supabaseNavigateur } from '@/lib/supabase/client';
import { libelleStatut } from '@/lib/reservations';
import { libelleMotifLitige, libelleStatutLitige } from '@/lib/litiges';
import { appeler, useLecture } from '../../_lib/rpc';
import { usePeut } from '../../_lib/contexte';
import { Charge, Garde } from '../../_composants/Etats';
import { Confirmation } from '../../_composants/Confirmation';
import { Chronologie, messageErreur, Retour, StatutCompte, type EntreeJournal } from '../../_composants/Elements';

type Partie = { id: string; nom: string | null; statut: string } | null;
type Detail = {
  litige: {
    id: string; created_at: string; statut: string; motif: string; description: string; decision: string | null;
    remboursement_propose_fcfa: number | null; traite_par_nom: string | null; traite_le: string | null;
  };
  ouvert_par: Partie;
  partie_adverse: Partie;
  reservation: { id: string; date: string; statut: string; prestation: string | null; montant: number | null; acompte: string; prestataire: string; prestataire_id: string; client_id: string };
  messages: { id: string; le: string; role: string; auteur: string | null; contenu: string; interne: boolean; piece: string | null }[];
  journal: EntreeJournal[];
};

function Piece({ chemin }: { chemin: string }) {
  const { t } = useOutils();
  const [erreur, setErreur] = useState(false);
  return (
    <button
      className="bouton discret"
      onClick={async () => {
        const { data } = await supabaseNavigateur().storage.from('litiges').createSignedUrl(chemin, 120);
        if (data?.signedUrl) window.open(data.signedUrl, '_blank', 'noopener');
        else setErreur(true);
      }}
    >
      {erreur ? t('Pièce inaccessible.') : t('Ouvrir la pièce jointe')}
    </button>
  );
}

export default function LitigeAdmin({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const o = useOutils();
  const { t } = o;
  const peut = usePeut();
  const lecture = useLecture<Detail>('admin_litige', { litige: id });
  const [message, setMessage] = useState('');
  const [interne, setInterne] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [decision, setDecision] = useState<string | null>(null);
  const [remboursement, setRemboursement] = useState('');
  const role = (r: string) => ({ client: t('Client'), prestataire: t('Prestataire'), equipe: t('Équipe') })[r] ?? r;

  async function ecrire(e: React.FormEvent) {
    e.preventDefault();
    const saisie = messageLitige.safeParse(message);
    if (!saisie.success) return setErreur(t(saisie.error.issues[0].message));
    setErreur(null);
    const { error } = await appeler('admin_ecrire_litige', { litige: id, contenu: saisie.data, interne });
    if (error) return setErreur(messageErreur(o, error));
    setMessage('');
    lecture.recharger();
  }

  const lienPartie = (p: Partie) =>
    p ? (
      <>
        {peut('users.read') ? (
          <Link className="lien" href={`/admin/utilisateurs/${p.id}`}>
            {p.nom ?? t('Sans nom')}
          </Link>
        ) : (
          p.nom
        )}{' '}
        {p.statut !== 'actif' ? <StatutCompte statut={p.statut} /> : null}
      </>
    ) : (
      t('Compte supprimé')
    );

  return (
    <Garde permission="disputes.read">
      <Retour href="/admin/litiges" libelle={t('Litiges')} />
      <Charge {...lecture}>
        {({ litige: l, ouvert_par, partie_adverse, reservation: r, messages, journal }) => {
          const clos = ['resolu', 'rejete', 'clos'].includes(l.statut);
          return (
            <>
              <div className="entete-page">
                <div className="pile">
                  <h1>{libelleMotifLitige(o, l.motif)}</h1>
                  <p className="secondaire">{t('Ouvert le {date}', { date: o.dateHeure(l.created_at) })}</p>
                </div>
                <span className={`statut litige-${l.statut}`}>{libelleStatutLitige(o, l.statut)}</span>
              </div>
              <div className="fiche-admin">
                <div className="pile large">
                  <section className="carte">
                    <h2>{t('Description')}</h2>
                    <p style={{ whiteSpace: 'pre-wrap' }}>{l.description}</p>
                    {l.decision ? (
                      <>
                        <h3>{t('Décision')}</h3>
                        <p style={{ whiteSpace: 'pre-wrap' }}>{l.decision}</p>
                      </>
                    ) : null}
                    {l.remboursement_propose_fcfa !== null ? (
                      <p className="laiton">{t('Remboursement proposé : {montant} — déclaratif, à régler entre les parties.', { montant: o.fcfa(l.remboursement_propose_fcfa) })}</p>
                    ) : null}
                  </section>
                  <section className="pile">
                    <h2>{t('Échanges du litige')}</h2>
                    <p className="note-source">{t('Fil propre au litige : la conversation privée des parties n’y figure pas. Les notes internes ne sont jamais montrées aux parties.')}</p>
                    {messages.length === 0 ? <p className="tertiaire">{t('Aucun échange pour l’instant.')}</p> : null}
                    {messages.map((m) => (
                      <div key={m.id} className={`carte ${m.interne ? 'note-interne' : ''}`}>
                        <span className="tertiaire">
                          {role(m.role)}
                          {m.auteur ? ` · ${m.auteur}` : ''} · {o.dateHeure(m.le)}
                          {m.interne ? ` · ${t('note interne')}` : ''}
                        </span>
                        <p style={{ whiteSpace: 'pre-wrap' }}>{m.contenu}</p>
                        {m.piece ? <Piece chemin={m.piece} /> : null}
                      </div>
                    ))}
                    {peut('disputes.manage') && !clos ? (
                      <form className="carte pile" onSubmit={ecrire}>
                        <label className="champ">
                          {interne ? t('Note interne (invisible des parties)') : t('Message aux deux parties')}
                          <textarea value={message} onChange={(e) => setMessage(e.target.value)} maxLength={4000} />
                        </label>
                        <label className="bascule">
                          <input type="checkbox" checked={interne} onChange={(e) => setInterne(e.target.checked)} />
                          <div className="petit">{t('Note interne seulement')}</div>
                        </label>
                        {erreur ? <p className="erreur" role="alert">{erreur}</p> : null}
                        <button className="bouton plein petit" disabled={!message.trim()}>
                          {t('Envoyer')}
                        </button>
                      </form>
                    ) : null}
                  </section>
                </div>
                <aside>
                  <section className="carte">
                    <h2>{t('Parties')}</h2>
                    <dl className="proprietes">
                      <dt>{t('Ouvert par')}</dt>
                      <dd>{lienPartie(ouvert_par)}</dd>
                      <dt>{t('Autre partie')}</dt>
                      <dd>{lienPartie(partie_adverse)}</dd>
                    </dl>
                  </section>
                  <section className="carte">
                    <h2>{t('Réservation')}</h2>
                    <dl className="proprietes">
                      <dt>{t('Prestation')}</dt>
                      <dd>
                        {peut('bookings.read') ? (
                          <Link className="lien" href={`/admin/reservations/${r.id}`}>
                            {r.prestation ?? `#${r.id.slice(0, 8)}`}
                          </Link>
                        ) : (
                          r.prestation
                        )}
                      </dd>
                      <dt>{t('Prestataire')}</dt>
                      <dd>{r.prestataire}</dd>
                      <dt>{t('Date')}</dt>
                      <dd>{o.dateCourte(r.date)}</dd>
                      <dt>{t('Statut')}</dt>
                      <dd>{libelleStatut(o, r.statut as never)}</dd>
                      <dt>{t('Montant')}</dt>
                      <dd>{r.montant !== null ? o.fcfa(r.montant) : '—'}</dd>
                    </dl>
                  </section>
                  {peut('disputes.manage') && !clos ? (
                    <section className="carte">
                      <h2>{t('Décision')}</h2>
                      <div className="ligne">
                        {l.statut === 'ouvert' ? (
                          <button className="bouton vide petit" onClick={() => setDecision('en_examen')}>
                            {t('Mettre en examen')}
                          </button>
                        ) : null}
                        <button className="bouton vide petit" onClick={() => setDecision('attente_infos')}>
                          {t('Demander des informations')}
                        </button>
                        <button className="bouton plein petit" onClick={() => setDecision('resolu')}>
                          {t('Résoudre')}
                        </button>
                        <button className="bouton vide petit" onClick={() => setDecision('rejete')}>
                          {t('Rejeter')}
                        </button>
                      </div>
                    </section>
                  ) : null}
                  <section className="carte">
                    <h2>{t('Historique administratif')}</h2>
                    <Chronologie entrees={journal} />
                  </section>
                </aside>
              </div>
              {decision ? (
                <Confirmation
                  ouverte
                  titre={
                    { en_examen: t('Mettre ce litige en examen ?'), attente_infos: t('Demander des informations ?'), resolu: t('Résoudre ce litige ?'), rejete: t('Rejeter ce litige ?') }[decision] ?? ''
                  }
                  texte={
                    decision === 'en_examen'
                      ? t('Le litige passe « En examen ».')
                      : decision === 'attente_infos'
                        ? t('Votre message est envoyé aux deux parties, qui peuvent répondre dans le litige.')
                        : t('La décision est envoyée aux deux parties et conservée au journal. Le litige est ensuite clos.')
                  }
                  libelleConfirmer={t('Confirmer')}
                  raison={decision === 'en_examen' ? 'facultative' : 'obligatoire'}
                  enPlus={
                    decision === 'resolu' ? (
                      <label className="champ">
                        {t('Remboursement proposé (FCFA, facultatif)')}
                        <input className="saisie" type="number" min={0} inputMode="numeric" value={remboursement} onChange={(e) => setRemboursement(e.target.value)} />
                        <span className="tertiaire">{t('Consigné seulement : aucun paiement ne transite par la plateforme.')}</span>
                      </label>
                    ) : undefined
                  }
                  fermer={() => setDecision(null)}
                  executer={async (raison) => {
                    let montant: number | null = null;
                    if (decision === 'resolu' && remboursement.trim()) {
                      const saisie = remboursementPropose.safeParse(Number(remboursement));
                      if (!saisie.success) return t(saisie.error.issues[0].message);
                      montant = saisie.data;
                    }
                    const { error } = await appeler('admin_decider_litige', {
                      litige: l.id,
                      statut: decision,
                      decision: raison || null,
                      remboursement_propose: montant,
                    });
                    if (error) return messageErreur(o, error);
                    setRemboursement('');
                    lecture.recharger();
                    return null;
                  }}
                />
              ) : null}
            </>
          );
        }}
      </Charge>
    </Garde>
  );
}
