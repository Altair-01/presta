'use client';
import { use, useCallback, useEffect, useRef, useState } from 'react';
import { reponseLitige } from '@presta/schemas';
import { supabaseNavigateur } from '@/lib/supabase/client';
import { Connecte } from '@/components/Connecte';
import { useOutils } from '@/components/Langue';
import { libelleMotifLitige, libelleStatutLitige } from '@/lib/litiges';
import { estPdf, normaliserImage, verifierPdf, TYPE_PDF } from '@/lib/client/medias';
import { Visionneuse } from '@/components/Visionneuse';
import { Chargement } from '@/components/Chargement';
import { ErreurChargement } from '@/components/ErreurChargement';
import { estIntrouvable } from '@/lib/erreurs';

/** Même plafond que le compartiment « litiges ». */
const TAILLE_MAX = 10 * 1024 * 1024;

type Detail = {
  litige: {
    id: string; cree_le: string; statut: string; motif: string; description: string; decision: string | null;
    remboursement_propose_fcfa: number | null; reservation_id: string; ouvert_par_moi: boolean;
  };
  reservation: { date: string; prestation: string | null; prestataire: string };
  messages: { id: string; le: string; role: string; de_moi: boolean; contenu: string; piece: string | null }[];
};

/** Une preuve jointe : photo entière (qui s'ouvre en grand) ou PDF (nouvel onglet). */
function Piece({ chemin }: { chemin: string }) {
  const { t } = useOutils();
  const [url, setUrl] = useState<string | null>(null);
  const [enGrand, setEnGrand] = useState(false);
  useEffect(() => {
    supabaseNavigateur()
      .storage.from('litiges')
      .createSignedUrl(chemin, 300)
      .then(({ data }) => setUrl(data?.signedUrl ?? null));
  }, [chemin]);
  if (!url) return null;
  if (estPdf(chemin)) {
    return (
      <a className="piece-document" href={url} target="_blank" rel="noreferrer" style={{ justifySelf: 'start' }}>
        {t('Pièce jointe : ouvrir le PDF')} ↗
      </a>
    );
  }
  return (
    <>
      <button type="button" onClick={() => setEnGrand(true)} aria-label={t('Pièce jointe, voir en grand')} style={{ justifySelf: 'start', padding: 0, border: 0, background: 'none', cursor: 'zoom-in' }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={url} alt="" style={{ display: 'block', maxWidth: 260, maxHeight: 260, width: 'auto', height: 'auto', borderRadius: 12, objectFit: 'contain' }} />
      </button>
      <Visionneuse photos={[url]} index={enGrand ? 0 : null} onFermer={() => setEnGrand(false)} />
    </>
  );
}

function Fil({ id }: { id: string }) {
  const o = useOutils();
  const { t } = o;
  const [d, setD] = useState<Detail | null | undefined>(undefined);
  const [echec, setEchec] = useState(false);
  const [texte, setTexte] = useState('');
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const fichier = useRef<HTMLInputElement>(null);

  const charger = useCallback(async () => {
    const { data, error } = await supabaseNavigateur().rpc('mon_litige', { litige: id });
    if (error && !estIntrouvable(error)) return setEchec(true);
    setEchec(false);
    setD(error ? null : (data as Detail));
  }, [id]);
  useEffect(() => {
    void charger();
  }, [charger]);

  async function repondre(e: React.FormEvent) {
    e.preventDefault();
    const saisie = reponseLitige.safeParse({ litige: id, contenu: texte });
    if (!saisie.success) return setErreur(t(saisie.error.issues[0].message));
    setEnvoi(true);
    setErreur(null);
    let piece: string | null = null;
    const f = fichier.current?.files?.[0];
    if (f) {
      // Une photo passe en JPEG, entière ; un PDF est contrôlé puis part tel quel.
      // L'extension suit le type réel du fichier, jamais son nom.
      let contenu: Blob | null = f;
      let probleme: string | null = null;
      if (f.type === TYPE_PDF) {
        const p = await verifierPdf(f, TAILLE_MAX);
        if (p) probleme = p === 'taille' ? t('Fichier trop lourd (10 Mo au plus).') : t('Ce fichier n’est pas un PDF lisible.');
      } else {
        contenu = await normaliserImage(f).catch(() => null);
        if (!contenu) probleme = t('Pièce refusée : images (JPEG, PNG, WebP) ou PDF, 10 Mo au plus.');
        else if (contenu.size > TAILLE_MAX) probleme = t('Fichier trop lourd (10 Mo au plus).');
      }
      if (probleme || !contenu) {
        setEnvoi(false);
        return setErreur(probleme);
      }
      const pdf = f.type === TYPE_PDF;
      piece = `${id}/${Date.now()}.${pdf ? 'pdf' : 'jpg'}`;
      const { error } = await supabaseNavigateur()
        .storage.from('litiges')
        .upload(piece, contenu, { contentType: pdf ? TYPE_PDF : 'image/jpeg', upsert: false });
      if (error) {
        setEnvoi(false);
        return setErreur(t('Pièce refusée : images (JPEG, PNG, WebP) ou PDF, 10 Mo au plus.'));
      }
    }
    const { error } = await supabaseNavigateur().rpc('repondre_litige', { ...saisie.data, piece: piece ?? undefined });
    // Réponse refusée : la pièce déposée ne reste pas en ligne sans message.
    if (error && piece) await supabaseNavigateur().storage.from('litiges').remove([piece]);
    setEnvoi(false);
    if (error) return setErreur(error.hint === 'litige_clos' ? t('Ce litige est clos.') : t('Envoi impossible pour le moment. Réessayez dans un instant.'));
    setTexte('');
    if (fichier.current) fichier.current.value = '';
    void charger();
  }

  if (d === undefined && echec) {
    return (
      <div className="page etroite">
        <ErreurChargement onReessayer={charger} />
      </div>
    );
  }
  if (d === undefined) return <Chargement />;
  if (d === null) {
    return (
      <div className="page etroite vide">
        <h2>{t('Litige introuvable')}</h2>
      </div>
    );
  }
  const clos = ['resolu', 'rejete', 'clos'].includes(d.litige.statut);
  const role = (r: string) => ({ client: t('Client'), prestataire: t('Prestataire'), equipe: t('Équipe Presta Konnect') })[r] ?? r;

  return (
    <div className="page etroite">
      <div className="pile">
        <h1>{libelleMotifLitige(o, d.litige.motif)}</h1>
        <p className="secondaire">
          {d.reservation.prestataire} · {o.dateCourte(d.reservation.date)} · <strong>{libelleStatutLitige(o, d.litige.statut)}</strong>
        </p>
      </div>
      <section className="carte">
        <strong>{t('Description')}</strong>
        <p className="secondaire" style={{ whiteSpace: 'pre-wrap' }}>
          {d.litige.description}
        </p>
        {d.litige.decision ? (
          <>
            <strong>{t('Décision de l’équipe')}</strong>
            <p style={{ whiteSpace: 'pre-wrap' }}>{d.litige.decision}</p>
          </>
        ) : null}
        {d.litige.remboursement_propose_fcfa !== null ? (
          <p className="laiton">
            {t('Remboursement proposé : {montant} (à régler entre les parties : aucun paiement ne transite par la plateforme).', {
              montant: o.fcfa(d.litige.remboursement_propose_fcfa),
            })}
          </p>
        ) : null}
      </section>
      <section className="pile">
        <h2>{t('Échanges')}</h2>
        {d.messages.length === 0 ? <p className="tertiaire">{t('Aucun échange pour l’instant.')}</p> : null}
        {d.messages.map((m) => (
          <div key={m.id} className={`carte ${m.de_moi ? 'cadre' : ''}`}>
            <span className="tertiaire">
              {m.de_moi ? t('Vous') : role(m.role)} · {o.dateHeure(m.le)}
            </span>
            <p style={{ whiteSpace: 'pre-wrap' }}>{m.contenu}</p>
            {m.piece ? <Piece chemin={m.piece} /> : null}
          </div>
        ))}
      </section>
      {clos ? (
        <p className="secondaire">{t('Ce litige est clos.')}</p>
      ) : (
        <form className="carte pile" onSubmit={repondre}>
          <label className="champ">
            {t('Votre message')}
            <textarea value={texte} onChange={(e) => setTexte(e.target.value)} maxLength={4000} />
          </label>
          <label className="champ">
            {t('Pièce jointe (facultatif) : photo ou PDF')}
            <input ref={fichier} type="file" accept="image/*,application/pdf" />
          </label>
          {erreur ? (
            <p className="erreur" role="alert">
              {erreur}
            </p>
          ) : null}
          <button className="bouton plein" disabled={envoi || !texte.trim()}>
            {t('Envoyer')}
          </button>
        </form>
      )}
    </div>
  );
}

export default function LitigePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <Connecte>{() => <Fil id={id} />}</Connecte>;
}
