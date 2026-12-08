import type { Metadata, Viewport } from 'next';
import './globals.css';
import RegisterSW from '@/components/RegisterSW';

export const metadata: Metadata = {
  title: { default: 'AXIOM – Din bolig. Din formue. Din fremtid.', template: '%s – AXIOM' },
  applicationName: 'AXIOM',
  appleWebApp: { capable: true, title: 'AXIOM', statusBarStyle: 'default' },
  icons: { apple: '/apple-touch-icon.png' },
  description: 'AXIOM er din personlige boligpartner. Vi hjælper dig med at forstå, optimere og udvikle værdien af din bolig.',
};

export const viewport: Viewport = { themeColor: '#2C3E35', viewportFit: 'cover' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="da">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,300;0,400;0,500;1,300;1,400&family=Plus+Jakarta+Sans:wght@300;400;500;600&display=swap" rel="stylesheet" />
      </head>
      <body>{children}<RegisterSW /></body>
    </html>
  );
}
