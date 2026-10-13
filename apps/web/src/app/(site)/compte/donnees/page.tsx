import type { Metadata } from 'next';
import { moiServeur } from '@/lib/session-serveur';
import { versConnexion } from '@/lib/connexion-serveur';
import { tServeur } from '@/lib/langue-serveur';
import { MesDonnees } from './MesDonnees';

export async function generateMetadata(): Promise<Metadata> {
  const t = await tServeur();
  return { title: t('Mes données') };
}

export default async function Donnees() {
  const moi = await moiServeur();
  if (!moi) return versConnexion('/compte/donnees');
  const t = await tServeur();
  return (
    <div className="page etroite">
      <div className="pile">
        <h1>{t('Mes données')}</h1>
        <p className="secondaire">{t('Vos droits sur les données que Presta Konnect garde à votre sujet.')}</p>
      </div>
      <MesDonnees />
    </div>
  );
}
