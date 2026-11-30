import type { Metadata, Viewport } from 'next';
import { Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { ThemeProvider } from '@/components/ThemeProvider';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { FirebaseAuthProvider } from '@/components/FirebaseAuthProvider';

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-jakarta',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-jetbrains',
  display: 'swap',
});

export const viewport: Viewport = {
  themeColor: '#0B1E3B',
  width: 'device-width',
  initialScale: 1,
};

export const metadata: Metadata = {
  title: 'LaundryPro — Manajemen Toko Laundry',
  description:
    'Sistem manajemen toko laundry enterprise dengan kasir POS, pelacakan status realtime, struk thermal/A4, dan dukungan offline PWA.',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'LaundryPro',
  },
  icons: {
    icon: '/icon.svg',
    apple: '/apple-touch-icon.png',
  },
  openGraph: {
    title: 'LaundryPro — Manajemen Toko Laundry',
    description:
      'Sistem manajemen toko laundry enterprise dengan kasir POS, pelacakan status realtime, struk thermal/A4, dan dukungan offline PWA.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'LaundryPro — Manajemen Toko Laundry',
    description:
      'Sistem manajemen toko laundry enterprise dengan kasir POS, pelacakan status realtime, struk thermal/A4, dan dukungan offline PWA.',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={`${jakarta.variable} ${jetbrainsMono.variable}`} suppressHydrationWarning>
      <body suppressHydrationWarning>
        <ThemeProvider>
          <ErrorBoundary>
            <FirebaseAuthProvider>{children}</FirebaseAuthProvider>
          </ErrorBoundary>
        </ThemeProvider>
      </body>
    </html>
  );
}
