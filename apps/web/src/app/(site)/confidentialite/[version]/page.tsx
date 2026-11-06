import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { outilsServeur, tServeur } from '@/lib/langue-serveur';
import { TexteJuridique, texteArchive } from '@/components/TexteJuridique';
import { ARCHIVES } from '@/contenu/juridique';

/** Version précédente, consultable pendant la transition (06/11/2026, docs/legal/annonce-0.5.md). */
export const dynamicParams = false;
export function generateStaticParams() {
  return Object.keys(ARCHIVES).map((version) => ({ version }));
}

export async function generateMetadata({ params }: { params: Promise<{ version: string }> }): Promise<Metadata> {
  const { version } = await params;
  const t = await tServeur();
  // Une version précédente n'a pas à être trouvée par les moteurs : la version applicable fait foi.
  return {
    title: `${t('Politique de confidentialité')} — ${t('version {version}', { version })}`,
    alternates: { canonical: '/confidentialite' },
    robots: { index: false, follow: true },
  };
}

export default async function Archive({ params }: { params: Promise<{ version: string }> }) {
  const { version } = await params;
  const trouve = texteArchive('confidentialite', version);
  if (!trouve) notFound();
  const o = await outilsServeur();
  return <TexteJuridique source={trouve.source} o={o} adresse="confidentialite" archive={trouve.archive} />;
}
