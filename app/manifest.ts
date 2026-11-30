import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: '/',
    name: 'LaundryPro — Manajemen Toko Laundry',
    short_name: 'LaundryPro',
    description:
      'Aplikasi enterprise manajemen toko laundry dengan kasir POS, status produksi realtime, struk thermal & A4, serta dukungan offline.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#0B1E3B',
    theme_color: '#0B1E3B',
    orientation: 'any',
    lang: 'id',
    icons: [
      {
        src: '/pwa-192x192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/pwa-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/pwa-maskable-512x512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}
