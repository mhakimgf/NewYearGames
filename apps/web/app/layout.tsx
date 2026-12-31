import type { Metadata, Viewport } from 'next';
import { Press_Start_2P, Space_Grotesk } from 'next/font/google';
import './globals.css';

const pressStart = Press_Start_2P({
  weight: '400',
  subsets: ['latin'],
  variable: '--font-arcade',
  display: 'swap',
});

const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  variable: '--font-sans',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'SI PALING | New Year Arcade 2027',
  description: 'Game pesta seru bareng 24 teman untuk malam tahun baru 2027.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  viewportFit: 'cover',
  themeColor: '#17152B',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className={`${pressStart.variable} ${spaceGrotesk.variable}`}>
      <body className="arcade-grid-bg antialiased selection:bg-arcade-yellow selection:text-arcade-bg">
        {children}
      </body>
    </html>
  );
}
