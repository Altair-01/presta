import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

/**
 * État du site pour une sonde de disponibilité externe (08/10/2026) : 200 si
 * le site répond et que la base répond, 503 sinon. Une lecture publique d'une
 * ligne (les régions), avec la clé anon : aucune donnée personnelle, rien de
 * renvoyé que l'état. Exemptée du filtre des lectures automatiques du proxy,
 * puisqu'une sonde en est une.
 */
export async function GET() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const cle = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const debut = Date.now();
  let base = false;
  try {
    const r = await fetch(`${url}/rest/v1/regions?select=code&limit=1`, {
      headers: { apikey: cle ?? '', Authorization: `Bearer ${cle ?? ''}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });
    base = r.ok;
  } catch {
    base = false;
  }
  return NextResponse.json(
    { site: 'ok', base: base ? 'ok' : 'injoignable', ms: Date.now() - debut },
    { status: base ? 200 : 503, headers: { 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' } },
  );
}
