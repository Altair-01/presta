'use client';
import { demandeDepassee, nomClient, teteDeSerie } from '@presta/schemas';
import { use, useCallback, useEffect, useRef, useState, Suspense, type ReactNode } from 'react';
import { useSearchParams } from 'next/navigation';
import { contexteFilWeb } from '@/lib/contexte-fil';
import Link from 'next/link';
import type { User } from '@supabase/supabase-js';
import type { Message, Proposition } from '@presta/types';
import { supabaseNavigateur } from '@/lib/supabase/client';
import { ErreurChargement } from '@/components/ErreurChargement';
import { envoyerPieceJointe, useUrlSignee } from '@/lib/client/medias';
import {
  echeanceLue,
  erreurCloture,
  libelleSerie,
  libelleStatut,
  messageCreneauRefuse,
  momentDemande,
  natureDemande,
  resumeCreneau,
  SELECTION_RESERVATION,
  texteMessage,
  type ReservationListee,
} from '@/lib/reservations';
import type { Outils } from '@/lib/outils';
import { Connecte } from '@/components/Connecte';
import { Signaler } from '@/components/Signaler';
import { Visionneuse } from '@/components/Visionneuse';
import { AnnulerDemande } from '@/components/AnnulerDemande';
import { Historique } from '@/components/Historique';
import { Report } from '@/components/Report';
import { useOutils } from '@/components/Langue';
import { Chargement } from '@/components/Chargement';
import { useBrouillonFil } from '@/lib/client/useBrouillonFil';
import { apresEnvoiBrouillon } from '@/lib/client/brouillons-fil';
import { fusionnerMessages, curseurMessages } from '@/lib/client/fil-messages';
import { useLectureFil } from '@/lib/client/useLectureFil';

type Conversation = {
  id: string;
  client_id: string;
  prestataire_id: string;
  prestataire: { nom_entreprise: string; profil_id: string; categories: { label: string } | null } | null;
  client: { nom_complet: string | null } | null;
};

const estExpiree = (p: Proposition) => p.statut === 'envoyee' && new Date(p.valable_jusqu_au).getTime() < Date.now();

function statutDevis(o: Outils, p: Proposition) {
  if (estExpiree(p)) return o.t('Expiré');
  return { envoyee: o.t('En attente de réponse'), acceptee: o.t('Accepté'), refusee: o.t('Refusé'), remplacee: o.t('Remplacé par un nouveau devis') }[p.statut];
}

/** La demande telle qu'elle a été envoyée, figée par le serveur. */
function CarteDemande({ r, horodatage, pourLeClient, moi, tete, o, onChange }: { r: ReservationListee; horodatage: string; pourLeClient: boolean; moi: string; tete: boolean; o: Outils; onChange: () => void }) {
  const { t, fcfa } = o;
  // Adresse précise si on a le droit de la lire (D4 : client, ou prestataire après confirmation ou partage).
  const [adresse, setAdresse] = useState<string | null>(null);
  useEffect(() => {
    let vivant = true;
    supabaseNavigateur()
      .rpc('adresse_reservation', { reservation: r.id })
      .then(({ data }) => {
        if (vivant) setAdresse((data as string | null) ?? null);
      });
    return () => {
      vivant = false;
    };
  }, [r.id, r.statut]);
  const reponses = (r.reponses_libellees ?? []) as { libelle: string; valeur: string }[];
  const options = (r.options_choisies ?? []) as { libelle: string; quantite: number }[];
  const estimation =
    r.estimation_fcfa !== null
      ? r.estimation_max_fcfa !== null
        ? t('{min} à {max}', { min: fcfa(r.estimation_fcfa), max: fcfa(r.estimation_max_fcfa) })
        : fcfa(r.estimation_fcfa)
      : null;
  const lignes: [string, string][] = [
    ...(r.prestation_titre ? [[t('Prestation'), o.catalogue(r.prestation_titre)] as [string, string]] : []),
    [r.urgence ? t('Quand') : r.hors_calendrier ? t('Livraison') : t('Créneau'), momentDemande(o, r)],
    ...(libelleSerie(o, r.serie_frequence, r.serie_occurrences) ? [[t('Répétition'), libelleSerie(o, r.serie_frequence, r.serie_occurrences)!] as [string, string]] : []),
    // Questions et réponses du modèle de métier, dans la langue de l'interface.
    ...reponses.map((x) => [o.modele(x.libelle), o.modele(x.valeur)] as [string, string]),
    // Lieu (D4) : la zone dès la demande ; l'adresse précise si on peut la lire, sinon la mention
    // qu'elle viendra à la confirmation. Une demande d'avant le 28/10 n'a que `lieu`.
    ...(r.zone ? [[t('Quartier'), r.zone] as [string, string]] : []),
    ...(adresse
      ? [[t('Adresse'), adresse] as [string, string]]
      : !r.zone && r.lieu
        ? [[t('Lieu'), r.lieu] as [string, string]]
        : !pourLeClient && r.statut === 'en_attente'
          ? [[t('Adresse'), t('communiquée à la confirmation')] as [string, string]]
          : []),
    ...(!r.prestation_titre && r.nb_personnes ? [[t('Personnes'), String(r.nb_personnes)] as [string, string]] : []),
    ...(r.quantite ? [[t('Quantité'), String(r.quantite)] as [string, string]] : []),
    ...(options.length ? [[t('Options'), options.map((x) => (x.quantite > 1 ? `${o.modele(x.libelle)} × ${x.quantite}` : o.modele(x.libelle))).join(', ')] as [string, string]] : []),
    ...(estimation ? [[t('Estimation'), r.serie_occurrences ? t('{prix} par date', { prix: estimation }) : estimation] as [string, string]] : []),
  ];
  return (
    <article className="carte carte-fil">
      <div className="ligne entre">
        <strong>{natureDemande(o, r)}</strong>
        <span className={`statut ${r.statut}`}>{libelleStatut(o, r.statut)}</span>
      </div>
      <dl>
        {lignes.map(([l, v], i) => (
          <div key={i} style={{ display: 'contents' }}>
            <dt>{l}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      {r.message ? <p style={{ whiteSpace: 'pre-line' }}>{r.message}</p> : null}
      <span className="tertiaire">
        {t('Envoyée le {date}', { date: o.dateHeure(horodatage) })}
        {pourLeClient && r.vue_le && r.statut === 'en_attente' ? t(' · Vue par le prestataire') : ''}
      </span>
      {pourLeClient && r.statut === 'en_attente' && tete ? <AnnulerDemande reservation={r} onAnnulee={onChange} /> : null}
      <Report r={r} moi={moi} o={o} onChange={onChange} />
      <Historique reservationId={r.id} o={o} />
    </article>
  );
}

function CarteDevis({ p, horodatage, pourLeClient, o, onRepondu }: { p: Proposition; horodatage: string; pourLeClient: boolean; o: Outils; onRepondu: () => void }) {
  const { t, fcfa } = o;
  const [encours, setEncours] = useState<'oui' | 'non' | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const ouvert = p.statut === 'envoyee' && !estExpiree(p);

  async function repondre(accepter: boolean) {
    setEncours(accepter ? 'oui' : 'non');
    const { error } = await supabaseNavigateur().rpc('repondre_devis', { proposition: p.id, accepter });
    setEncours(null);
    if (error) {
      const messages: Record<string, string> = {
        devis_expire: t('Ce devis a expiré. Demandez-en un nouveau au prestataire.'),
        devis_clos: t('Ce devis a déjà reçu une réponse.'),
        demande_close: t('Cette demande est close.'),
        creneau_indisponible: messageCreneauRefuse(o, error.details, true),
        bloque: t('Vous ne pouvez plus écrire dans cette conversation.'),
      };
      return setErreur((error.hint && messages[error.hint]) || t('Réponse non enregistrée. Vérifiez votre connexion, puis réessayez.'));
    }
    onRepondu();
  }

  return (
    <article className="carte carte-fil" style={{ opacity: ouvert || p.statut === 'acceptee' ? 1 : 0.7 }}>
      <div className="ligne entre">
        <strong>{t('Devis')}</strong>
        <span className={p.statut === 'acceptee' ? 'laiton petit' : 'secondaire petit'}>{statutDevis(o, p)}</span>
      </div>
      <dl>
        {p.lignes.map((l, i) => (
          <div key={i} style={{ display: 'contents' }}>
            <dt>{l.libelle}</dt>
            <dd className="chiffres" style={{ textAlign: 'right' }}>
              {fcfa(l.montant_fcfa)}
            </dd>
          </div>
        ))}
        <dt style={{ color: 'var(--creme)', fontWeight: 600 }}>{t('Total')}</dt>
        <dd className="laiton chiffres" style={{ textAlign: 'right', fontWeight: 600 }}>
          {fcfa(p.total_fcfa)}
        </dd>
      </dl>
      {p.message ? <p style={{ whiteSpace: 'pre-line' }}>{p.message}</p> : null}
      <span className="tertiaire">
        {t('Envoyé le {date}', { date: o.dateHeure(horodatage) })}
        {p.statut === 'envoyee' ? t(' · valable jusqu’au {date}', { date: o.dateCourte(p.valable_jusqu_au) }) : ''}
      </span>
      {erreur ? <p className="erreur" role="alert">{erreur}</p> : null}
      {pourLeClient && ouvert ? (
        <div className="ligne">
          <button className="bouton plein" disabled={encours !== null} onClick={() => repondre(true)}>
            {t('Accepter')}
          </button>
          <button className="bouton vide" disabled={encours !== null} onClick={() => repondre(false)}>
            {t('Refuser')}
          </button>
        </div>
      ) : null}
    </article>
  );
}

/** Pièce jointe, montrée entière : une photo s'ouvre en grand, un document dans un nouvel onglet. */
function PieceJointe({ m, o }: { m: Message; o: Outils }) {
  const url = useUrlSignee(m.media_chemin);
  const [enGrand, setEnGrand] = useState(false);
  if (!url) return <span className="tertiaire">…</span>;
  if (m.media_type === 'document') {
    return (
      <a className="piece-document" href={url} target="_blank" rel="noreferrer">
        <span>
          <strong style={{ display: 'block' }}>{m.contenu || o.t('Document PDF')}</strong>
          <span className="tertiaire petit">{o.t('PDF · ouvrir')} ↗</span>
        </span>
      </a>
    );
  }
  if (m.media_type === 'video') {
    // Vidéo filmée par une personne : il n'existe pas de sous-titres à joindre.
    // oxlint-disable-next-line jsx-a11y/media-has-caption
    return <video src={url} controls preload="metadata" aria-label={o.t('Vidéo envoyée dans la conversation')} />;
  }
  return (
    <>
      <button type="button" onClick={() => setEnGrand(true)} aria-label={o.t('Photo envoyée dans la conversation, voir en grand')} style={{ padding: 0, border: 0, background: 'none', cursor: 'zoom-in', display: 'block' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt="" />
      </button>
      <Visionneuse photos={[url]} index={enGrand ? 0 : null} onFermer={() => setEnGrand(false)} />
    </>
  );
}

const PAGE_MESSAGES = 50;

function FilConversation({ id, moi, reservationChoisie }: { id: string; moi: User; reservationChoisie?: string }) {
  const o = useOutils();
  const { t } = o;
  const supabase = supabaseNavigateur();
  const [conversation, setConversation] = useState<Conversation | null | undefined>(undefined);
  const [messages, setMessages] = useState<Message[] | null>(null);
  const [echecFil, setEchecFil] = useState(false);
  const [echecContexte, setEchecContexte] = useState(false);
  const requeteContexte = useRef(0);
  const [toutCharge, setToutCharge] = useState(false);
  const [reservations, setReservations] = useState<ReservationListee[]>([]);
  const [propositions, setPropositions] = useState<Proposition[]>([]);
  const [saisie, setSaisie] = useBrouillonFil(moi.id, id);
  const [premierNonLu, setPremierNonLu] = useState<string | undefined>(undefined);
  const [echecAnciens, setEchecAnciens] = useState(false);
  const [chargementAnciens, setChargementAnciens] = useState(false);
  const vivant = useRef(true);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [action, setAction] = useState<{ encours: boolean; erreur?: string }>({ encours: false });
  // Déclarer ou confirmer la fin d'une prestation se fait en deux temps : l'engagement, puis l'action.
  const [etape, setEtape] = useState<'declarer' | 'valider' | null>(null);
  // Blocage de l'autre personne (Apple l'exige des messageries) : seul son auteur le voit.
  const [bloqueParMoi, setBloqueParMoi] = useState(false);
  const [confirmerBlocage, setConfirmerBlocage] = useState(false);
  const autre = conversation ? (conversation.client_id === moi.id ? conversation.prestataire?.profil_id : conversation.client_id) : null;
  useEffect(() => {
    if (!autre) return;
    supabase
      .from('blocages')
      .select('bloque_id')
      .eq('bloqueur_id', moi.id)
      .eq('bloque_id', autre)
      .maybeSingle()
      .then(({ data }) => setBloqueParMoi(!!data));
  }, [supabase, moi.id, autre]);
  async function changerBlocage(bloquer: boolean) {
    if (!autre) return;
    const { error } = bloquer
      ? await supabase.from('blocages').insert({ bloqueur_id: moi.id, bloque_id: autre })
      : await supabase.from('blocages').delete().eq('bloqueur_id', moi.id).eq('bloque_id', autre);
    setConfirmerBlocage(false);
    if (error && error.code !== '23505') return setErreur(t('Action non enregistrée. Vérifiez votre connexion, puis réessayez.'));
    setErreur(null);
    setBloqueParMoi(bloquer);
  }
  const bas = useRef<HTMLDivElement>(null);
  const conteneur = useRef<HTMLDivElement>(null);
  const composeur = useRef<HTMLDivElement>(null);
  const fichier = useRef<HTMLInputElement>(null);

  const chargerContexte = useCallback(async () => {
    const numero = ++requeteContexte.current;
    try {
    const [{ data: c, error: erreurConversation }, { data: r, error: erreurReservations }] = await Promise.all([
      supabase
        .from('conversations')
        .select('id, client_id, prestataire_id, prestataire:prestataires(nom_entreprise, profil_id, categories(label)), client:profils!conversations_client_id_fkey(nom_complet)')
        .eq('id', id)
        .maybeSingle(),
      supabase.from('reservations').select(SELECTION_RESERVATION).eq('conversation_id', id).order('created_at', { ascending: false }),
    ]);
    if (requeteContexte.current !== numero) return;
    if (erreurConversation || erreurReservations) return setEchecContexte(true);
    setEchecContexte(false);
    setConversation((c as unknown as Conversation) ?? null);
    const liste = (r ?? []) as unknown as ReservationListee[];
    setReservations(liste);
    if (liste.length) {
      const { data: p } = await supabase
        .from('propositions')
        .select('*')
        .in(
          'reservation_id',
          liste.map((x) => x.id),
        );
      if (requeteContexte.current === numero) setPropositions((p ?? []) as Proposition[]);
    }
    } catch { if (requeteContexte.current === numero) setEchecContexte(true); }
  }, [supabase, id]);
  useEffect(() => {
    vivant.current = true;
    return () => { vivant.current = false; requeteContexte.current += 1; };
  }, []);

  const marquerLus = useCallback(async (ids: string[]) => {
    if (!vivant.current || !ids.length) return false;
    const date = new Date().toISOString();
    const { data, error } = await supabase.from('messages').update({ lu_le: date }).eq('conversation_id', id)
      .in('id', ids).is('lu_le', null).neq('auteur_id', moi.id).select('id, lu_le');
    if (!vivant.current || error) return false;
    let confirmes = data ?? [];
    if (confirmes.length < ids.length) {
      const verification = await supabase.from('messages').select('id, lu_le').eq('conversation_id', id).in('id', ids).neq('auteur_id', moi.id);
      if (!vivant.current || verification.error) return false;
      confirmes = verification.data ?? [];
    }
    if (confirmes.length !== ids.length || confirmes.some((m) => !m.lu_le)) return false;
    const dates = new Map(confirmes.map((m) => [m.id, m.lu_le]));
    setMessages((liste) => liste?.map((m) => dates.has(m.id) ? { ...m, lu_le: dates.get(m.id)! } : m) ?? null);
    return true;
  }, [supabase, id, moi.id]);
  const lecture = useLectureFil({ messages, compte: moi.id, pret: !!conversation && messages !== null, marquerLus, conteneur, composeur, bas });

  useEffect(() => {
    let actif = true;
    let charge = false;
    const directs: Message[] = [];
    void chargerContexte();
    void Promise.all([supabase
      .from('messages')
      .select('*')
      .eq('conversation_id', id)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false }).limit(PAGE_MESSAGES),
      supabase.from('messages').select('id').eq('conversation_id', id).is('lu_le', null).neq('auteur_id', moi.id)
        .order('created_at').order('id').limit(1).maybeSingle(),
    ]).then(([{ data, error }, premier]) => {
        if (!actif) return;
        if (error || premier.error) return setEchecFil(true);
        const recus = (data ?? []) as Message[];
        charge = true;
        setPremierNonLu(premier.data?.id);
        setMessages(fusionnerMessages(recus, directs));
        setToutCharge(recus.length < PAGE_MESSAGES);
      }).catch(() => { if (actif) setEchecFil(true); });
    const canal = supabase
      .channel(`fil-${id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages', filter: `conversation_id=eq.${id}` }, (e) => {
        const recu = e.new as Message;
        if (!actif || !recu?.id) return;
        if (!charge) { directs.push(recu); return; }
        setMessages((liste) => {
          const l = liste ?? [];
          const i = l.findIndex((m) => m.id === recu.id);
          // Un message plus ancien que ceux affichés (lu à l'ouverture) : ignoré.
          if (i === -1 && e.eventType !== 'INSERT') return l;
          return fusionnerMessages(l, [recu]);
        });
        if (recu.lu_le) setPremierNonLu((ancien) => ancien === recu.id ? undefined : ancien);
        if (e.eventType === 'INSERT') {
          // Demande, devis, réponse au devis : le contexte a peut-être changé.
          if (recu.type !== 'texte' || recu.contenu.startsWith('Devis de')) chargerContexte();
        }
      });
    void supabase.realtime.setAuth().then(() => { if (actif) canal.subscribe(); }).catch(() => {});
    return () => {
      actif = false;
      supabase.removeChannel(canal);
    };
  }, [supabase, id, moi.id, chargerContexte]);

  async function plusAnciens() {
    if (!messages?.length || chargementAnciens) return;
    setChargementAnciens(true);
    setEchecAnciens(false);
    try {
    const { data, error } = await supabase
      .from('messages')
      .select('*')
      .eq('conversation_id', id)
      .or(curseurMessages(messages[0]))
      .order('created_at', { ascending: false })
      .order('id', { ascending: false }).limit(PAGE_MESSAGES);
    if (!vivant.current) return;
    if (error) return setEchecAnciens(true);
    const precedents = (data ?? []) as Message[];
    lecture.conserverPosition();
    setMessages((liste) => fusionnerMessages(precedents, liste ?? []));
    setToutCharge(precedents.length < PAGE_MESSAGES);
    } catch { if (vivant.current) setEchecAnciens(true); }
    finally { if (vivant.current) setChargementAnciens(false); }
  }

  if (echecFil) {
    return (
      <div className="page etroite">
        <ErreurChargement onReessayer={() => window.location.reload()} />
      </div>
    );
  }
  if (echecContexte) return <ErreurChargement onReessayer={chargerContexte} />;
  if (conversation === undefined || messages === null) return <Chargement />;
  if (conversation === null) {
    return (
      <div className="page etroite vide">
        <h2>{t('Conversation indisponible. Vérifiez votre connexion.')}</h2>
      </div>
    );
  }

  const jeSuisClient = conversation.client_id === moi.id;
  const nom = jeSuisClient ? conversation.prestataire?.nom_entreprise ?? t('Prestataire') : nomClient(conversation.client?.nom_complet, conversation.client_id, t('Client'));
  const parId = new Map(reservations.map((r) => [r.id, r]));
  const parDevis = new Map(propositions.map((p) => [p.id, p]));
  const { courante, enCours, aRepondre, aCloturer, aValider, declaree, contestee } = contexteFilWeb(reservations, moi.id, reservationChoisie);
  if (reservationChoisie !== undefined && !courante) {
    return <div className="page etroite vide">
      <h2>{t('Cette réservation n’est pas accessible dans cette conversation.')}</h2>
      <Link className="bouton vide" href={`/messages/${id}`}>{t('Afficher la conversation')}</Link>
    </div>;
  }
  const devisEnAttente = aRepondre ? propositions.find((p) => p.reservation_id === aRepondre.id && p.statut === 'envoyee' && !estExpiree(p)) ?? null : null;
  const surDevis = aRepondre?.prestation_mecanique === 'devis';
  // Créneau déjà commencé : le serveur refuserait la confirmation (27/10/2026). Reste « Refuser ».
  const depassee = aRepondre ? demandeDepassee(aRepondre) : false;
  const dernierDeMoi = [...messages].reverse().find((m) => m.auteur_id === moi.id);

  async function terminer(fonction: 'declarer_prestation_terminee' | 'valider_prestation', reservationId: string) {
    setAction({ encours: true });
    const { error } = await supabase.rpc(fonction, { reservation: reservationId });
    if (error) return setAction({ encours: false, erreur: erreurCloture(o, error.hint) });
    setAction({ encours: false });
    setEtape(null);
    chargerContexte();
  }

  async function changerStatut(reservationId: string, statut: 'confirmee' | 'refusee') {
    setAction({ encours: true });
    const { error } = await supabase.from('reservations').update({ statut }).eq('id', reservationId);
    if (error) {
      return setAction({
        encours: false,
        erreur:
          error.hint === 'creneau_indisponible'
            ? messageCreneauRefuse(o, error.details)
            : error.hint === 'pas_tete_de_serie'
              ? t('Répondez d’abord à la première date encore en attente de cette série.')
              : t('Réponse non enregistrée. Vérifiez votre connexion, puis réessayez.'),
      });
    }
    setAction({ encours: false });
    chargerContexte();
  }

  async function envoyerTexte(e: React.FormEvent) {
    e.preventDefault();
    const contenu = saisie.trim();
    if (!contenu || envoi) return;
    const finirBrouillon = apresEnvoiBrouillon(moi.id, id, saisie);
    setEnvoi(true);
    try {
    const { data, error } = await supabase.from('messages').insert({ conversation_id: id, auteur_id: moi.id, contenu }).select().single();
    if (!error && data) finirBrouillon();
    if (!vivant.current) return;
    if (error || !data)
      return setErreur(
        error?.hint === 'bloque'
          ? t('Vous ne pouvez plus écrire dans cette conversation.')
          : error?.hint === 'trop_vite'
            ? t('Vous envoyez beaucoup de messages à la suite. Patientez une minute, puis réessayez.')
            : t('Message non envoyé. Vérifiez votre connexion.'),
      );
    // Affiché tout de suite, sans attendre l'écho du temps réel (dédoublonné par id).
    setMessages((l) => fusionnerMessages(l ?? [], [data as Message]));
    lecture.allerDernier();
    setErreur(null);
    } catch { if (vivant.current) setErreur(t('Message non envoyé. Vérifiez votre connexion.')); }
    finally { if (vivant.current) setEnvoi(false); }
  }

  async function joindre(f: File | undefined) {
    if (!f) return;
    setEnvoi(true);
    const probleme = await envoyerPieceJointe(f, id, moi.id);
    if (!vivant.current) return;
    if (!probleme) lecture.allerDernier();
    setEnvoi(false);
    setErreur(
      probleme === 'video'
        ? t('Ce format vidéo ne se lit pas sur tous les téléphones. Envoyez un MP4 ou un MOV.')
        : probleme === 'image'
          ? t('Cette photo n’a pas pu être lue. Envoyez une photo JPEG ou PNG.')
          : probleme === 'pdf'
            ? t('Ce fichier n’est pas un PDF lisible.')
            : probleme === 'taille'
              ? t('Fichier trop lourd : 25 Mo au maximum.')
              : probleme === 'bloque'
                ? t('Vous ne pouvez plus écrire dans cette conversation.')
                : probleme === 'trop_vite'
                  ? t('Vous envoyez beaucoup de messages à la suite. Patientez une minute, puis réessayez.')
                : probleme
                ? t('Pièce jointe non envoyée. Réessayez.')
                : null,
    );
    if (fichier.current) fichier.current.value = '';
  }

  return (
    <div className="page etroite" style={{ paddingBottom: 0 }}>
      <div className="ligne entre" style={{ alignItems: 'flex-start' }}>
        <div className="pile" style={{ gap: 4 }}>
          <Link className="lien petit retour-messages" href="/messages">
            ← {t('Messages')}
          </Link>
          <h1 style={{ fontSize: 28 }}>{nom}</h1>
          <p className="secondaire">
            {[!reservationChoisie && reservations.length > 1 ? t('{nombre} réservations', { nombre: reservations.length }) : courante ? momentDemande(o, courante) : null, o.catalogue(conversation.prestataire?.categories?.label)].filter(Boolean).join(' · ')}
          </p>
        </div>
        <div className="ligne">
          {courante && (reservationChoisie || reservations.length === 1) ? <span className={`statut ${courante.statut}`}>{libelleStatut(o, courante.statut)}</span> : null}
          {jeSuisClient && !enCours && !bloqueParMoi ? (
            <Link className="bouton vide petit" href={`/prestataires/${conversation.prestataire_id}/reserver`}>
              {t('Réserver')}
            </Link>
          ) : null}
          {bloqueParMoi ? null : (
            <button type="button" className="bouton discret petit" onClick={() => setConfirmerBlocage(true)}>
              {t('Bloquer')}
            </button>
          )}
        </div>
      </div>
      {confirmerBlocage ? (
        <div className="carte pile" role="alertdialog" aria-labelledby="titre-blocage">
          <strong id="titre-blocage">{t('Bloquer {nom} ?', { nom })}</strong>
          <p className="secondaire petit">
            {t('Vous ne recevrez plus ses messages ni ses demandes, et vous ne pourrez plus lui écrire. Vous pourrez le débloquer depuis Mon compte, « Personnes bloquées ».')}
          </p>
          <div className="ligne">
            <button type="button" className="bouton plein petit" onClick={() => changerBlocage(true)}>
              {t('Bloquer')}
            </button>
            <button type="button" className="bouton discret petit" onClick={() => setConfirmerBlocage(false)}>
              {t('Annuler')}
            </button>
          </div>
        </div>
      ) : null}

      <div className="fil" ref={conteneur}>
        {premierNonLu && !messages.some((m) => m.id === premierNonLu) && !toutCharge ? <p className="secondaire petit" role="status">{t('Des messages non lus sont plus anciens.')}</p> : null}
        {toutCharge ? null : (
          <button className="bouton discret" style={{ justifySelf: 'center' }} disabled={chargementAnciens} onClick={plusAnciens}>
            {chargementAnciens ? t('Chargement…') : t('Messages précédents')}
          </button>
        )}
        {echecAnciens ? <p className="erreur" role="alert">{t('Impossible de charger les messages précédents. Réessayez.')}</p> : null}
        {messages.length === 0 ? <p className="tertiaire" style={{ textAlign: 'center' }}>{t('Posez vos questions avant de réserver : disponibilités, tarif, lieu.')}</p> : null}
        {messages.map((m, index) => {
          let contenu: ReactNode;
          if (m.type === 'demande') {
            const r = m.reservation_id ? parId.get(m.reservation_id) : undefined;
            if (!r) return null;
            contenu = <CarteDemande r={r} horodatage={m.created_at} pourLeClient={jeSuisClient} moi={moi.id} tete={teteDeSerie(r, reservations)} o={o} onChange={chargerContexte} />;
          } else if (m.type === 'proposition' && m.proposition_id && parDevis.get(m.proposition_id)) {
            contenu = <CarteDevis p={parDevis.get(m.proposition_id)!} horodatage={m.created_at} pourLeClient={jeSuisClient} o={o} onRepondu={chargerContexte} />;
          } else {
          const deMoi = m.auteur_id === moi.id;
          contenu = (
            <div className="fil" style={{ gap: 4 }}>
              <div className={`bulle ${deMoi ? 'moi' : 'autre'}`}>{m.type === 'media' ? <PieceJointe m={m} o={o} /> : texteMessage(o, m.contenu)}</div>
              <span className={`heure chiffres ${deMoi ? 'moi' : ''}`}>
                {new Date(m.created_at).toLocaleTimeString(o.locale, { hour: 'numeric', minute: '2-digit' })}
                {deMoi && m.id === dernierDeMoi?.id && m.lu_le ? t(' · Lu') : ''}
                {deMoi ? null : (
                  <>
                    {' · '}
                    <Signaler cible="message" id={m.id} compact />
                  </>
                )}
              </span>
            </div>
          );
          }
          return <div key={m.id} className="fil-message" data-message-id={m.id}>
            {index === 0 || m.created_at.slice(0, 10) !== messages[index - 1].created_at.slice(0, 10) ? <p className="fil-jour"><span>{o.dateCourte(m.created_at.slice(0, 10))}</span></p> : null}
            {m.id === lecture.repere ? <p className="fil-non-lus">{t('Nouveaux messages')}</p> : null}
            {contenu}
          </div>;
        })}
        <div ref={bas} />
      </div>

      <div className="composeur" ref={composeur}>
        {lecture.horsVue.haut.length ? <button type="button" className="bouton vide" onClick={() => lecture.allerMessage(lecture.horsVue.haut[0])}>↑ {t('Messages non lus plus haut : {nombre}', { nombre: lecture.horsVue.haut.length })}</button> : null}
        {lecture.horsVue.bas.length ? <button type="button" className="bouton plein" onClick={() => lecture.allerMessage(lecture.horsVue.bas[0])}>↓ {lecture.horsVue.bas.length === 1 ? t('Nouveau message') : t('{nombre} nouveaux messages', { nombre: lecture.horsVue.bas.length })}</button> : null}
        {lecture.echec ? <div className="ligne entre" role="alert"><span>{t('Lecture non enregistrée. Réessayez.')}</span><button type="button" className="bouton vide" onClick={lecture.reessayer}>{t('Réessayer')}</button></div> : null}
        {aRepondre ? (
          <div className="carte pile" style={{ padding: 14 }}>
            <p className="secondaire petit">
              {depassee
                ? t('La date de cette demande est passée : elle ne peut plus être confirmée. Refusez-la pour la clore, ou écrivez au client.')
                : devisEnAttente
                ? t('Devis envoyé. Le client peut l’accepter tant qu’il est valable.')
                : surDevis
                  ? t('Cette demande attend votre devis.')
                  : t('Cette demande attend votre réponse. Confirmer bloque le créneau dans votre planning.')}
            </p>
            {action.erreur ? <p className="erreur" role="alert">{action.erreur}</p> : null}
            <div className="ligne">
              {depassee ? null : devisEnAttente || surDevis ? (
                <Link className={`bouton ${devisEnAttente ? 'vide' : 'plein'}`} href={`/devis/${aRepondre.id}`}>
                  {devisEnAttente ? t('Modifier le devis') : t('Envoyer un devis')}
                </Link>
              ) : (
                <>
                  <button className="bouton plein" disabled={action.encours} onClick={() => changerStatut(aRepondre.id, 'confirmee')}>
                    {t('Confirmer')}
                  </button>
                  <Link className="bouton discret" href={`/devis/${aRepondre.id}`}>
                    {t('Proposer un devis plutôt')}
                  </Link>
                </>
              )}
              <button className="bouton vide" disabled={action.encours} onClick={() => changerStatut(aRepondre.id, 'refusee')}>
                {t('Refuser')}
              </button>
            </div>
          </div>
        ) : aValider ? (
          <div className="carte pile" style={{ padding: 14 }}>
            {etape === 'valider' ? (
              <>
                <strong>{t('Confirmer la prestation ?')}</strong>
                <p className="secondaire petit">
                  {[
                    nom,
                    aValider.prestation_titre ? o.catalogue(aValider.prestation_titre) : null,
                    resumeCreneau(o, aValider),
                    aValider.lieu,
                    aValider.prix_convenu_fcfa !== null ? t('prix convenu : {fcfa}', { fcfa: o.fcfa(aValider.prix_convenu_fcfa) }) : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                <p className="petit">
                  {t('En confirmant, vous reconnaissez que la prestation indiquée a été réalisée conformément aux éléments affichés et que cette action sera enregistrée dans l’historique de la réservation.')}
                </p>
                {action.erreur ? <p className="erreur" role="alert">{action.erreur}</p> : null}
                <div className="ligne">
                  <button className="bouton plein" disabled={action.encours} onClick={() => terminer('valider_prestation', aValider.id)}>
                    {t('Confirmer')}
                  </button>
                  <button className="bouton vide" disabled={action.encours} onClick={() => setEtape(null)}>
                    {t('Annuler')}
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="secondaire petit">
                  {aValider.validation_echeance
                    ? t('{nom} indique avoir terminé la prestation. Confirmez-la, ou signalez un problème avant le {echeance} : sans réponse, elle sera confirmée.', {
                        nom,
                        echeance: echeanceLue(o, aValider.validation_echeance),
                      })
                    : t('{nom} indique avoir terminé la prestation. Confirmez-la, ou signalez un problème.', { nom })}
                </p>
                <div className="ligne">
                  <button className="bouton plein" onClick={() => setEtape('valider')}>
                    {t('Confirmer la prestation')}
                  </button>
                  <Link className="bouton vide" href={`/litiges/nouveau?reservation=${aValider.id}`}>
                    {t('Signaler un problème')}
                  </Link>
                </div>
              </>
            )}
          </div>
        ) : aCloturer ? (
          <div className="carte pile" style={{ padding: 14 }}>
            {etape === 'declarer' ? (
              <>
                <strong>{t('Déclarer la prestation terminée ?')}</strong>
                <p className="petit">
                  {t('En déclarant la prestation terminée, vous confirmez que les services prévus ont été exécutés conformément à la commande. Le client pourra la confirmer ou signaler un problème.')}
                </p>
                {action.erreur ? <p className="erreur" role="alert">{action.erreur}</p> : null}
                <div className="ligne">
                  <button className="bouton plein" disabled={action.encours} onClick={() => terminer('declarer_prestation_terminee', aCloturer.id)}>
                    {t('Déclarer')}
                  </button>
                  <button className="bouton vide" disabled={action.encours} onClick={() => setEtape(null)}>
                    {t('Annuler')}
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="secondaire petit">{t('Prestation faite ? Déclarez-la terminée : le client pourra la confirmer, puis laisser un avis.')}</p>
                <button className="bouton vide" onClick={() => setEtape('declarer')}>
                  {t('Déclarer la prestation terminée')}
                </button>
              </>
            )}
          </div>
        ) : declaree?.validation_echeance ? (
          <p className="carte secondaire petit" role="status" style={{ padding: 14 }}>
            {t('Prestation déclarée terminée. Le client a jusqu’au {echeance} pour la confirmer ou signaler un problème.', {
              echeance: echeanceLue(o, declaree.validation_echeance),
            })}
          </p>
        ) : contestee ? (
          <p className="carte secondaire petit" role="status" style={{ padding: 14 }}>
            {t('Un litige est en cours sur cette prestation : l’équipe Presta Konnect l’examine.')}
          </p>
        ) : null}

        {erreur ? <p className="erreur" role="alert">{erreur}</p> : null}
        {bloqueParMoi ? (
          <div className="carte ligne entre" role="status">
            <span className="secondaire petit">{t('Vous avez bloqué {nom} : plus de message ni de demande entre vous.', { nom })}</span>
            <button type="button" className="bouton vide petit" onClick={() => changerBlocage(false)}>
              {t('Débloquer')}
            </button>
          </div>
        ) : (
        <>
        {/* Contre le contournement (09/10/2026) : le serveur masque les coordonnées tant
            qu'aucune réservation n'est confirmée ; on le dit avant qu'on écrive. */}
        {!reservations.some((r) => r.statut === 'confirmee' || r.statut === 'terminee') ? (
          <p className="tertiaire petit" style={{ margin: 0 }}>
            {t('Numéros, e-mails et réseaux sociaux sont masqués jusqu’à la confirmation d’une réservation : réservez ici pour être protégé.')}
          </p>
        ) : null}
        <form className="ligne" onSubmit={envoyerTexte} style={{ flexWrap: 'nowrap', alignItems: 'flex-end' }}>
          <input ref={fichier} type="file" accept="image/*,video/mp4,video/quicktime,application/pdf" hidden onChange={(e) => joindre(e.target.files?.[0])} />
          <button type="button" className="bouton vide" aria-label={t('Joindre une photo, une vidéo ou un document')} title={t('Joindre une photo, une vidéo ou un document')} disabled={envoi} onClick={() => fichier.current?.click()}>
            +
          </button>
          <textarea
            className="saisie"
            rows={1}
            maxLength={2000}
            value={saisie}
            placeholder={t('Écrire un message')}
            aria-label={t('Message')}
            style={{ minHeight: 46, flex: 1 }}
            onChange={(e) => setSaisie(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
          />
          <button className="bouton plein" disabled={envoi || !saisie.trim()}>
            {t('Envoyer')}
          </button>
        </form>
        </>
        )}
      </div>
    </div>
  );
}

function FilSelectionne({ id, moi }: { id: string; moi: User }) {
  const reservation = useSearchParams().get('reservation') ?? undefined;
  return <FilConversation key={JSON.stringify([id, moi.id, reservation ?? null])} id={id} moi={moi} reservationChoisie={reservation} />;
}

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <Suspense fallback={<Chargement />}><Connecte>{(moi) => <FilSelectionne id={id} moi={moi} />}</Connecte></Suspense>;
}
