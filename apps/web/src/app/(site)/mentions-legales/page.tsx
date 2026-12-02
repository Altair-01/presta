import type { Metadata } from 'next';
import { outilsServeur, tServeur } from '@/lib/langue-serveur';
import { TexteJuridique } from '@/components/TexteJuridique';
import { mentions } from '@/contenu/juridique';

export async function generateMetadata(): Promise<Metadata> {
  const t = await tServeur();
  return { title: t('Mentions légales'), alternates: { canonical: '/mentions-legales' } };
}

export default async function MentionsLegales() {
  const o = await outilsServeur();
  return <TexteJuridique source={mentions} o={o} adresse="mentions-legales" />;
}
