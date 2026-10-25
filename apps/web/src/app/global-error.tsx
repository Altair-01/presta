'use client';
import { useEffect } from 'react';
import { remonterErreur } from '@/lib/remontee';

/**
 * Dernier recours (25/10/2026) : une erreur dans la mise en page racine elle-même (langue,
 * cookies, police…). Elle remplace tout le document, sans le fournisseur de langue ni la feuille
 * de style du site : texte dans les deux langues, styles en attributs (permis par la politique
 * de sécurité). Sans ce fichier, Next affichait sa page par défaut, en anglais, sans rien remonter.
 */
export default function ErreurGlobale({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    if (!error.digest) remonterErreur('site', error, location.pathname);
  }, [error]);
  const bouton = { padding: '12px 20px', borderRadius: 14, fontWeight: 700, fontSize: 16, cursor: 'pointer', textDecoration: 'none' };
  return (
    <html lang="fr">
      <body
        style={{
          margin: 0, minHeight: '100vh', display: 'grid', placeItems: 'center', padding: '24px 16px', boxSizing: 'border-box',
          fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif', background: '#FFFAF5', color: '#35150F',
        }}
      >
        <main role="alert" style={{ maxWidth: 520, textAlign: 'center', display: 'grid', gap: 16 }}>
          <h1 style={{ margin: 0, fontSize: 26 }}>Le site n’a pas pu s’afficher.</h1>
          <p style={{ margin: 0, lineHeight: 1.6, color: '#5C4038' }}>
            Vérifiez votre connexion, puis réessayez. Si le problème continue, écrivez-nous à contact@prestakonnect.com.
          </p>
          <p lang="en" style={{ margin: 0, lineHeight: 1.6, color: '#7D6A61' }}>
            The website could not be displayed. Check your connection and try again.
          </p>
          <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button type="button" onClick={() => retry()} style={{ ...bouton, border: 0, background: 'linear-gradient(135deg, #FF9F43, #FF6B3D)', color: '#35150F' }}>
              Réessayer · Try again
            </button>
            {/* oxlint-disable-next-line next/no-html-link-for-pages -- la mise en page a échoué : rechargement complet voulu */}
            <a href="/" style={{ ...bouton, border: '1px solid #E8D5C8', color: '#35150F', background: '#fff' }}>
              Accueil · Home
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
