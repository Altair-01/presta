// Accès concurrents aux reports (revue du 28/10/2026, PK-13), sur la base LOCALE uniquement.
// Chaque action part dans sa propre connexion `psql` (une transaction, comme un appel de l'API), en
// même temps que les autres ; on vérifie ensuite qu'aucun interblocage n'est sorti, qu'aucun créneau
// n'est pris deux fois et que chaque série est entière (toutes ses dates déplacées, ou aucune).
//   node scripts/test-concurrence-reports.mjs           (variable DB_URL, sinon la base locale)
import { spawn } from 'node:child_process';

const DB = process.env.DB_URL ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
if (!/@(127\.0\.0\.1|localhost):/.test(DB)) throw new Error('Base locale uniquement');

let echecs = 0;
const verifier = (ok, libelle) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${libelle}`);
  if (!ok) echecs++;
};

/** Une connexion, une transaction. Rend { ok, hint, detail, sortie }. */
function psql(sql) {
  return new Promise((resolve) => {
    const p = spawn('psql', [DB, '-qAt', '-v', 'ON_ERROR_STOP=1'], { stdio: ['pipe', 'pipe', 'pipe'] });
    let sortie = '';
    let erreur = '';
    p.stdout.on('data', (d) => (sortie += d));
    p.stderr.on('data', (d) => (erreur += d));
    p.on('close', (code) => {
      const hint = /HINT:\s+(\S+)/.exec(erreur)?.[1] ?? null;
      const detail = /DETAIL:\s+(\S+)/.exec(erreur)?.[1] ?? null;
      const etat = /ERROR:\s+(\w+):/.exec(erreur)?.[1] ?? null;
      resolve({ ok: code === 0, hint, detail, etat, interblocage: /deadlock/i.test(erreur), sortie: sortie.trim(), erreur });
    });
    p.stdin.end(`\\set VERBOSITY verbose\n${sql}\n`);
  });
}

/** Une action d'un utilisateur, dans sa transaction (`attente` : secondes gardées avant le commit). */
const en = (uid, sql, attente = 0) =>
  psql(`begin;
select set_config('request.jwt.claims', '{"sub": "${uid}", "role": "authenticated"}', true);
set local role authenticated;
${sql};
${attente ? `select pg_sleep(${attente});` : ''}
commit;`);

const lire = async (sql) => (await psql(sql)).sortie;
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

// Jours utilisés (capacité 1) : séries du scénario 1 à J+40+17i (+8, +15), demandes du scénario 5 à
// J+43+17i, scénario 6 à J+213, scénarios 2 à 4 de J+300 à J+361.
// ─── Données jetables ─────────────────────────────────────────────────────────
const CLIENT = 'cc000000-0000-4000-8000-0000000000c1';
const PRESTA = 'cc000000-0000-4000-8000-0000000000b2';
const FICHE = 'cc000000-0000-4000-8000-0000000000f1';
const PRESTATION = 'cc000000-0000-4000-8000-0000000000e1';
const nettoyer = () =>
  psql(`
delete from public.reports where reservation_id in (select id from public.reservations where prestataire_id = '${FICHE}');
delete from public.reservations where prestataire_id = '${FICHE}';
delete from public.prestations where prestataire_id = '${FICHE}';
delete from public.prestataires where id = '${FICHE}';
delete from auth.users where id in ('${CLIENT}', '${PRESTA}');`);

await nettoyer();
const limiteAvant = (await psql(`select valeur from public.parametres where cle = 'reservation.demandes_en_attente_max'`)).sortie;
const prep = await psql(`
insert into auth.users (id, email, raw_user_meta_data) values
  ('${CLIENT}', 'cc-client@audit.test', '{"nom_complet": "Client Concurrence", "role": "client"}'),
  ('${PRESTA}', 'cc-presta@audit.test', '{"nom_complet": "Presta Concurrence", "role": "prestataire"}');
insert into public.prestataires (id, profil_id, category_id, nom_entreprise, region, verifie, verifie_at)
values ('${FICHE}', '${PRESTA}', (select id from public.categories where parent_id is not null order by sort_order limit 1),
        'Atelier Concurrence', 'dakar', true, now());
insert into public.prestations (id, prestataire_id, titre, mecanique, forme, regle_prix, prix_fcfa, accepte_recurrence)
values ('${PRESTATION}', '${FICHE}', 'Ménage', 'demande', 'journee', 'fixe', 8000, true);
update public.parametres set valeur = '50' where cle = 'reservation.demandes_en_attente_max';`);
if (!prep.ok) throw new Error(prep.erreur);

/** Une série hebdomadaire de trois dates à J+debut, en attente ; rend l'id de la 1re. */
async function serie(debut) {
  const id = crypto.randomUUID();
  const r = await en(CLIENT, `insert into public.reservations (id, prestataire_id, client_id, date_evenement, prestation_id, serie_frequence, serie_occurrences)
    values ('${id}', '${FICHE}', '${CLIENT}', current_date + ${debut}, '${PRESTATION}', 'hebdo', 3)`);
  if (!r.ok) throw new Error(r.erreur);
  return id;
}
const rang = (s, n) => lire(`select id from public.reservations where serie_id = '${s}' and serie_rang = ${n}`);
const proposer = async (res, date, portee) => {
  const r = await en(CLIENT, `select public.proposer_report('${res}', current_date + ${date}, null, '${portee}')`);
  if (!r.ok) throw new Error(r.erreur);
  return lire(`select id from public.reports where reservation_id = '${res}' and statut = 'proposee'`);
};
const accepter = (rapport, attente = 0) => en(PRESTA, `select public.repondre_report('${rapport}', true)`, attente);
const confirmer = (res, attente = 0) => en(PRESTA, `update public.reservations set statut = 'confirmee' where id = '${res}'`, attente);
// Un jour compte deux réservations confirmées : double réservation (capacité 1).
const doublons = () =>
  lire(`select count(*) from (select date_evenement from public.reservations
          where prestataire_id = '${FICHE}' and statut = 'confirmee' group by date_evenement having count(*) > 1) d`);

try {
  // ─── 1. Confirmation d'une série pendant l'acceptation d'un report sur sa 2e date ──
  // Le chemin d'interblocage relevé par la revue : confirmation (1re date → verrou prestataire → dates
  // suivantes) contre acceptation (proposition → dates → verrou prestataire). 15 tirages, décalés.
  let interblocages = 0;
  let incoherences = 0;
  for (let i = 0; i < 15; i++) {
    const s = await serie(40 + i * 17);
    const r2 = await rang(s, 2);
    const rapport = await proposer(r2, 40 + i * 17 + 8, 'suivantes');
    const [a, b] = await Promise.all([confirmer(s, 0.3), pause(i % 3 === 0 ? 0 : 50).then(() => accepter(rapport, 0.3))]);
    if (a.interblocage || b.interblocage || a.etat === '40P01' || b.etat === '40P01') interblocages++;
    const etat = await lire(`select string_agg(statut || ':' || (date_evenement - current_date), ',' order by serie_rang)
                               from public.reservations where serie_id = '${s}'`);
    const attendu = `confirmee:${40 + i * 17},confirmee:${40 + i * 17 + 8},confirmee:${40 + i * 17 + 15}`;
    if (!(a.ok && b.ok && etat === attendu)) incoherences++;
  }
  verifier(interblocages === 0, `confirmation de série et report simultanés : aucun interblocage (15 tirages)`);
  verifier(incoherences === 0, `… et chaque série confirmée, 2e et 3e dates déplacées d'un jour`);

  // ─── 2. Deux propositions d'une même série acceptées en même temps ────────────
  {
    const s = await serie(300);
    await confirmer(s);
    const r1 = s;
    const r3 = await rang(s, 3);
    const p1 = await proposer(r1, 302, 'occurrence');
    const p3 = await proposer(r3, 316, 'occurrence');
    const [a, b] = await Promise.all([accepter(p1, 0.3), accepter(p3, 0.3)]);
    verifier(!a.interblocage && !b.interblocage && a.ok && b.ok, 'deux reports d\'une même série acceptés ensemble : les deux passent');
    verifier((await lire(`select string_agg((date_evenement - current_date)::text, ',' order by serie_rang) from public.reservations where serie_id = '${s}'`)) === '302,307,316',
      '… chacune à sa nouvelle date');
  }

  // ─── 3. Report d'une date et des suivantes, en même temps que le report d'une seule date ──
  {
    const s = await serie(320);
    await confirmer(s);
    const r2 = await rang(s, 2);
    const pTous = await proposer(s, 321, 'suivantes');
    const pUne = await proposer(r2, 330, 'occurrence');
    const [a, b] = await Promise.all([accepter(pTous, 0.3), accepter(pUne, 0.3)]);
    verifier(!a.interblocage && !b.interblocage, 'report « suivantes » et report d\'une date : aucun interblocage');
    // Le second servi trouve la 2e date déjà déplacée : refus propre, ou acceptation sur l'état relu.
    const issues = [a, b].map((x) => (x.ok ? 'ok' : x.hint)).sort().join('+');
    verifier(['ok+report_impossible', 'ok+ok'].includes(issues), `… issues cohérentes (${issues})`);
    verifier((await doublons()) === '0', '… aucun jour pris deux fois');
  }

  // ─── 4. Confirmation d'une autre demande sur le jour visé par un report ───────
  {
    let doubles = 0;
    let erreurs = 0;
    for (let i = 0; i < 8; i++) {
      const jour = 337 + i * 3;
      const autre = crypto.randomUUID();
      await en(CLIENT, `insert into public.reservations (id, prestataire_id, client_id, date_evenement) values ('${autre}', '${FICHE}', '${CLIENT}', current_date + ${jour})`);
      const seule = crypto.randomUUID();
      await en(CLIENT, `insert into public.reservations (id, prestataire_id, client_id, date_evenement) values ('${seule}', '${FICHE}', '${CLIENT}', current_date + ${jour + 1})`);
      await confirmer(seule);
      const rapport = await proposer(seule, jour, 'occurrence');
      const [a, b] = await Promise.all([confirmer(autre, 0.2), accepter(rapport, 0.2)]);
      if (a.interblocage || b.interblocage) erreurs++;
      // Exactement une des deux passe : l'autre est refusée « pris ».
      const issues = [a, b].map((x) => (x.ok ? 'ok' : `${x.hint}/${x.detail}`)).sort().join('+');
      if (issues !== 'creneau_indisponible/pris+ok') erreurs++;
      if ((await doublons()) !== '0') doubles++;
    }
    verifier(doubles === 0, 'confirmation et report sur le même jour : jamais de double réservation (8 tirages)');
    verifier(erreurs === 0, '… une seule des deux passe, l\'autre est refusée « pris », sans interblocage');
  }

  // ─── 5. Annulation par le client pendant l'acceptation d'un report (demande en attente) ──
  {
    let erreurs = 0;
    for (let i = 0; i < 10; i++) {
      const res = crypto.randomUUID();
      await en(CLIENT, `insert into public.reservations (id, prestataire_id, client_id, date_evenement) values ('${res}', '${FICHE}', '${CLIENT}', current_date + ${43 + i * 17})`);
      const rapport = await proposer(res, 44 + i * 17, 'occurrence');
      const [a, b] = await Promise.all([
        en(CLIENT, `update public.reservations set statut = 'annulee' where id = '${res}'`, 0.2),
        accepter(rapport, 0.2),
      ]);
      if (a.interblocage || b.interblocage || !a.ok) erreurs++;
      if (!b.ok && b.hint !== 'report_impossible') erreurs++;
      const statut = await lire(`select statut from public.reservations where id = '${res}'`);
      if (statut !== 'annulee') erreurs++;
    }
    verifier(erreurs === 0, 'annulation pendant un report : l\'annulation tient, le report passe avant ou est refusé proprement (10 tirages)');
  }

  // ─── 6. Report et expiration des demandes (D2), si la fonction existe ─────────
  const d2 = (await lire(`select count(*) from pg_proc where proname = 'expirer_demandes'`)) === '1';
  if (d2) {
    const res = crypto.randomUUID();
    await en(CLIENT, `insert into public.reservations (id, prestataire_id, client_id, date_evenement) values ('${res}', '${FICHE}', '${CLIENT}', current_date + 213)`);
    const rapport = await proposer(res, 214, 'occurrence');
    const [a, b] = await Promise.all([
      psql(`begin; update public.parametres set valeur = '1' where cle = 'reservation.expiration_active';
            select public.expirer_demandes(); select pg_sleep(0.2); rollback;`),
      accepter(rapport, 0.2),
    ]);
    verifier(!a.interblocage && !b.interblocage && a.ok && b.ok, 'expiration (D2) et report simultanés : aucun interblocage');
  } else {
    console.log('SKIP  expiration (D2) : fonction absente de cette base');
  }

  verifier((await doublons()) === '0', 'bilan : aucun jour pris deux fois chez le prestataire');
} finally {
  await nettoyer();
  await psql(`update public.parametres set valeur = '${limiteAvant}' where cle = 'reservation.demandes_en_attente_max'`);
}

console.log(echecs ? `\n${echecs} échec(s)` : '\nTout est passé.');
process.exit(echecs ? 1 : 0);
