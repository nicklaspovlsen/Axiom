import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'AXIOM – Home Wealth Management',
    short_name: 'AXIOM',
    description: 'Din bolig, dine lån og din formue samlet ét sted.',
    start_url: '/app',
    scope: '/',
    display: 'standalone',
    background_color: '#F9F5F2',
    theme_color: '#2C3E35',
    lang: 'da',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
