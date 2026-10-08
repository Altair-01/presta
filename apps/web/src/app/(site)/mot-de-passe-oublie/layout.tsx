import type { Metadata } from 'next';
import { NON_INDEXEE } from '@/lib/seo';

/** Formulaire sans valeur de recherche : non indexé, liens suivis. */
export const metadata: Metadata = { robots: NON_INDEXEE };

export default function Disposition({ children }: { children: React.ReactNode }) {
  return children;
}
