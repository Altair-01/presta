import type { MetadataRoute } from 'next';

/** Manifeste web (charte « Orange ») : nom, couleurs et icônes quand le site est ajouté à l'écran d'accueil. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Presta Konnect',
    short_name: 'Presta',
    lang: 'fr-SN',
    start_url: '/',
    display: 'standalone',
    background_color: '#FFFAF5',
    theme_color: '#FF6B3D',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-512-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
