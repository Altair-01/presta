import { headers } from 'next/headers';
import { jsonLd } from '@/lib/seo';

/**
 * Données structurées (schema.org) d'une page. Elles décrivent ce que la page
 * affiche, rien de plus ; le texte est échappé (lib/seo.ts, jsonLd). Le nonce
 * de la politique de sécurité accompagne la balise, comme tout script du site.
 */
export async function JsonLd({ donnees }: { donnees: object | object[] }) {
  const nonce = (await headers()).get('x-nonce') ?? undefined;
  const graphe = { '@context': 'https://schema.org', '@graph': Array.isArray(donnees) ? donnees : [donnees] };
  return <script type="application/ld+json" nonce={nonce} dangerouslySetInnerHTML={{ __html: jsonLd(graphe) }} />;
}
