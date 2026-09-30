import { NextResponse, type NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

/**
 * Signal d'activité de la page : la personne se sert du site sans changer de
 * page (elle écrit un message, remplit un formulaire). Le proxy, qui voit
 * passer la requête, repousse l'échéance d'inactivité ; il n'y a rien d'autre
 * à faire ici. Réservé aux requêtes de ce site.
 */
export async function POST(requete: NextRequest) {
  const site = requete.headers.get('sec-fetch-site');
  if (site && site !== 'same-origin') return new NextResponse(null, { status: 403 });
  return new NextResponse(null, { status: 204, headers: { 'Cache-Control': 'private, no-store, max-age=0' } });
}
