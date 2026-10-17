import { expect, test } from '@playwright/test';
import { connecte, jour, lire, rest, rpc, service } from './outils';
import { numeroTest } from '../numero-test';

// Phase 8 — logique métier et fraude : concurrence (double réservation,
// limites), engagements (devis, avis), et abus directs. Base locale.

async function clientsJetables(n: number, prefixe: string) {
  const s = service();
  const liste: { id: string; email: string; motDePasse: string; jeton: string }[] = [];
  for (let i = 0; i < n; i++) {
    const email = `audit-${prefixe}-${i}-${Date.now()}@audit.test`;
    const motDePasse = `Audit-${crypto.randomUUID()}A1`;
    const { data, error } = await s.auth.admin.createUser({ email, password: motDePasse, email_confirm: true, user_metadata: { telephone: numeroTest(), nom_complet: `Audit ${prefixe} ${i}`, role: 'client' } });
    if (error) throw error;
    const { session } = await connecte({ id: data.user.id, email, motDePasse });
    liste.push({ id: data.user.id, email, motDePasse, jeton: session.access_token });
  }
  return liste;
}
const supprimer = async (ids: string[]) => {
  const s = service();
  await s.from('reservations').delete().in('client_id', ids);
  for (const id of ids) await s.auth.admin.deleteUser(id);
};

test('FRAUD-001 double réservation : 5 confirmations simultanées sur la même journée (capacité 1)', async () => {
  const d = lire();
  const s = service();
  await s.from('prestataires').update({ capacite: 1 }).eq('id', d.fiches.B);
  const clients = await clientsJetables(5, 'course');
  try {
    const date = jour(45);
    const ids: string[] = [];
    for (const c of clients) {
      const r = await rest('reservations', {
        methode: 'POST', jeton: c.jeton, entetes: { Prefer: 'return=representation' },
        corps: { client_id: c.id, prestataire_id: d.fiches.B, date_evenement: date, message: 'Audit : course' },
      });
      expect(r.statut, r.texte).toBe(201);
      ids.push((r.json as { id: string }[])[0].id);
    }
    const jetonPresta = (await connecte(d.comptes.prestaB)).session.access_token;
    const reponses = await Promise.all(ids.map((id) => rest(`reservations?id=eq.${id}`, {
      methode: 'PATCH', jeton: jetonPresta, corps: { statut: 'confirmee' }, entetes: { Prefer: 'return=representation' },
    })));
    const { data } = await s.from('reservations').select('id').eq('prestataire_id', d.fiches.B).eq('date_evenement', date).eq('statut', 'confirmee');
    test.info().annotations.push({ type: 'constat', description: `${data!.length} réservation(s) confirmée(s) sur 5 confirmations simultanées (statuts HTTP : ${reponses.map((r) => r.statut).join(', ')})` });
    expect(data!.length, 'réservations confirmées pour un créneau de capacité 1').toBe(1);
  } finally {
    await supprimer(clients.map((c) => c.id));
  }
});

test('FRAUD-002 limite de 3 demandes en attente : 10 demandes simultanées', async () => {
  const d = lire();
  const [c] = await clientsJetables(1, 'limite');
  try {
    const reponses = await Promise.all(Array.from({ length: 10 }, (_, i) => rest('reservations', {
      methode: 'POST', jeton: c.jeton, entetes: { Prefer: 'return=minimal' },
      corps: { client_id: c.id, prestataire_id: d.fiches.A, date_evenement: jour(60 + i), message: `Audit : rafale ${i}` },
    })));
    const { count } = await service().from('reservations').select('id', { count: 'exact', head: true }).eq('client_id', c.id).eq('statut', 'en_attente');
    test.info().annotations.push({ type: 'constat', description: `${count} demande(s) en attente créées sur 10 simultanées (limite : 3) ; HTTP ${reponses.map((r) => r.statut).join(',')}` });
    expect(count).toBeLessThanOrEqual(3);
  } finally {
    await supprimer([c.id]);
  }
});

test('FRAUD-003 devis accepté deux fois en même temps : une seule confirmation, au prix du devis', async () => {
  const d = lire();
  const [c] = await clientsJetables(1, 'devis');
  try {
    const r = await rest('reservations', {
      methode: 'POST', jeton: c.jeton, entetes: { Prefer: 'return=representation' },
      corps: { client_id: c.id, prestataire_id: d.fiches.A, date_evenement: jour(70), message: 'Audit : devis' },
    });
    const resa = (r.json as { id: string }[])[0].id;
    const jetonPresta = (await connecte(d.comptes.prestaA)).session.access_token;
    const devis = await rpc('proposer_devis', { reservation: resa, lignes: [{ libelle: 'Forfait', montant_fcfa: 75000 }], message: 'Audit', validite_jours: 7 }, jetonPresta);
    expect(devis.statut, devis.texte).toBe(200);
    const proposition = devis.json as string;
    const reponses = await Promise.all([1, 2, 3].map(() => rpc('repondre_devis', { proposition, accepter: true }, c.jeton)));
    const acceptees = reponses.filter((x) => x.statut < 300).length;
    const ligne = (await service().from('reservations').select('statut, prix_convenu_fcfa').eq('id', resa).single()).data!;
    test.info().annotations.push({ type: 'constat', description: `${acceptees} acceptation(s) réussie(s) sur 3 ; réservation ${ligne.statut} à ${ligne.prix_convenu_fcfa} FCFA` });
    expect(acceptees).toBe(1);
    expect(ligne.statut).toBe('confirmee');
    expect(ligne.prix_convenu_fcfa).toBe(75000);
  } finally {
    await supprimer([c.id]);
  }
});

test('FRAUD-004 avis : un seul par réservation, même envoyé en double au même moment', async () => {
  const d = lire();
  const s = service();
  const avant = (await s.from('avis').select('id').eq('reservation_id', d.reservations.AB)).data!.length;
  const jetonA = (await connecte(d.comptes.clientA)).session.access_token;
  await Promise.all([1, 2, 3].map(() => rest('avis', { methode: 'POST', jeton: jetonA, corps: { reservation_id: d.reservations.AB, client_id: d.comptes.clientA.id, prestataire_id: d.fiches.B, note: 5 } })));
  const apres = (await s.from('avis').select('id').eq('reservation_id', d.reservations.AB)).data!.length;
  expect(apres).toBe(avant);
});

test('FRAUD-005 réservation à une date passée ou un jour fermé : refusée', async () => {
  const d = lire();
  const s = service();
  const jetonB = (await connecte(d.comptes.clientB)).session.access_token;
  const passee = await rest('reservations', { methode: 'POST', jeton: jetonB, corps: { client_id: d.comptes.clientB.id, prestataire_id: d.fiches.A, date_evenement: jour(-1) } });
  expect(passee.statut, 'date passée').toBeGreaterThanOrEqual(400);
  const fermee = jour(50);
  await s.from('disponibilites').insert({ prestataire_id: d.fiches.A, date: fermee, disponible: false });
  try {
    const r = await rest('reservations', { methode: 'POST', jeton: jetonB, corps: { client_id: d.comptes.clientB.id, prestataire_id: d.fiches.A, date_evenement: fermee } });
    expect(r.statut, 'jour fermé').toBeGreaterThanOrEqual(400);
  } finally {
    await s.from('disponibilites').delete().eq('prestataire_id', d.fiches.A).eq('date', fermee);
  }
});

test('FRAUD-006 un prestataire réserve sa propre fiche (préalable à un faux avis)', async () => {
  const d = lire();
  const jeton = (await connecte(d.comptes.prestaB)).session.access_token;
  const r = await rest('reservations', {
    methode: 'POST', jeton, entetes: { Prefer: 'return=representation' },
    corps: { client_id: d.comptes.prestaB.id, prestataire_id: d.fiches.B, date_evenement: jour(80), message: 'Audit : auto-réservation' },
  });
  test.info().annotations.push({ type: 'constat', description: `auto-réservation → HTTP ${r.statut}` });
  if (r.statut < 300) await service().from('reservations').delete().eq('id', (r.json as { id: string }[])[0].id);
  expect(r.statut, 'un prestataire peut réserver sa propre fiche').toBeGreaterThanOrEqual(400);
});

test('FRAUD-007 devis : montants négatifs, nuls ou démesurés refusés', async () => {
  const d = lire();
  const jetonPresta = (await connecte(d.comptes.prestaA)).session.access_token;
  for (const lignes of [
    [{ libelle: 'Remise', montant_fcfa: -50000 }],
    [{ libelle: 'Gratuit', montant_fcfa: 0 }],
    [{ libelle: 'Démesuré', montant_fcfa: 1_000_000_000 }],
    [{ libelle: 'A', montant_fcfa: 60000 }, { libelle: 'Remise cachée', montant_fcfa: -59999 }],
  ]) {
    const r = await rpc('proposer_devis', { reservation: d.reservations.AA, lignes, message: null, validite_jours: 7 }, jetonPresta);
    expect(r.statut, JSON.stringify(lignes)).toBeGreaterThanOrEqual(400);
  }
});

test('FRAUD-008 réservation directe : 5 clients réservent le même créneau au même instant (capacité 1)', async () => {
  const d = lire();
  const s = service();
  await s.from('prestataires').update({ capacite: 1 }).eq('id', d.fiches.A);
  const { data: prestation, error } = await s
    .from('prestations')
    .insert({ prestataire_id: d.fiches.A, titre: 'Audit instantané', mecanique: 'instantanee', forme: 'creneau', regle_prix: 'fixe', prix_fcfa: 10000, duree_minutes: 60, champs: [], actif: true } as never)
    .select('id').single();
  expect(error).toBeNull();
  const clients = await clientsJetables(5, 'directe');
  try {
    const date = jour(46);
    const reponses = await Promise.all(clients.map((c) => rest('reservations', {
      methode: 'POST', jeton: c.jeton, entetes: { Prefer: 'return=minimal' },
      corps: { client_id: c.id, prestataire_id: d.fiches.A, prestation_id: prestation!.id, date_evenement: date, type_creneau: 'horaire', heure_debut: '10:00', duree_heures: 1 },
    })));
    const { data } = await s.from('reservations').select('id, statut').eq('prestataire_id', d.fiches.A).eq('date_evenement', date).in('client_id', clients.map((c) => c.id));
    const confirmees = data!.filter((r) => r.statut === 'confirmee').length;
    test.info().annotations.push({ type: 'constat', description: `${confirmees} confirmée(s), ${data!.length} créée(s) sur 5 réservations directes simultanées ; HTTP ${reponses.map((r) => r.statut).join(',')} ; ${reponses.find((r) => r.statut >= 400)?.texte.slice(0, 120) ?? ''}` });
    expect(data!.length, 'aucune réservation créée : la charge de test est à revoir').toBeGreaterThan(0);
    expect(confirmees, 'réservations confirmées pour un créneau de capacité 1').toBe(1);
  } finally {
    await supprimer(clients.map((c) => c.id));
    await s.from('prestations').delete().eq('id', prestation!.id);
  }
});
