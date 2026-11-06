import type { Metadata } from 'next';
import { outilsServeur, tServeur } from '@/lib/langue-serveur';
import { TexteJuridique } from '@/components/TexteJuridique';
import { confidentialite } from '@/contenu/juridique';

export async function generateMetadata(): Promise<Metadata> {
  const t = await tServeur();
  return { title: t('Politique de confidentialité'), alternates: { canonical: '/confidentialite' } };
}

export default async function Confidentialite() {
  const o = await outilsServeur();
  return <TexteJuridique source={confidentialite} o={o} adresse="confidentialite" />;
}
