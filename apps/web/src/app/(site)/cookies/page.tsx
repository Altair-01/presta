import type { Metadata } from 'next';
import { outilsServeur, tServeur } from '@/lib/langue-serveur';
import { TexteJuridique } from '@/components/TexteJuridique';
import { cookies as detailCookies } from '@/contenu/juridique';

/** Détail des cookies (05/11/2026) : la section 11 de la politique de confidentialité y renvoie. */
export async function generateMetadata(): Promise<Metadata> {
  const t = await tServeur();
  return { title: t('Détail des cookies'), alternates: { canonical: '/cookies' } };
}

export default async function DetailCookies() {
  const o = await outilsServeur();
  return <TexteJuridique source={detailCookies} o={o} />;
}
