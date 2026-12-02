import type { Metadata } from 'next';
import { outilsServeur, tServeur } from '@/lib/langue-serveur';
import { TexteJuridique } from '@/components/TexteJuridique';
import { conditions } from '@/contenu/juridique';

export async function generateMetadata(): Promise<Metadata> {
  const t = await tServeur();
  return { title: t('Conditions d’utilisation'), alternates: { canonical: '/conditions' } };
}

export default async function Conditions() {
  const o = await outilsServeur();
  return <TexteJuridique source={conditions} o={o} adresse="conditions" />;
}
