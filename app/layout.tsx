import type { Metadata, Viewport } from 'next';
import { Atkinson_Hyperlegible, JetBrains_Mono, Jersey_15 } from 'next/font/google';
import { Analytics } from '@vercel/analytics/next';
import { GameProvider } from '@/components/game/GameProvider';
import './globals.css';

const display = Jersey_15({ weight: '400', subsets: ['latin'], variable: '--font-display' });
const body = Atkinson_Hyperlegible({ weight: ['400', '700'], subsets: ['latin'], variable: '--font-body' });
const mono = JetBrains_Mono({ weight: ['400', '700'], subsets: ['latin'], variable: '--font-mono' });

const description = 'Type real Git commands and watch branches grow, merge and rebase. A free pixel-art adventure that teaches Git from git init to rebase. No account needed.';

export const metadata: Metadata = {
  metadataBase: new URL('https://gitnexa.vercel.app'),
  title: { default: 'GitWorld: learn Git by watching it move', template: '%s | GitWorld' },
  description,
  openGraph: { title: 'GitWorld: learn Git by watching it move', description, url: '/', siteName: 'GitWorld', type: 'website' },
  twitter: { card: 'summary_large_image' },
  verification: { google: 'QCSVHjNjERMhCDSQWT7xplfJUJQo5Qa0nEN2nNkQ-6M' },
};

export const viewport: Viewport = { themeColor: '#14142b' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${mono.variable}`}>
      <body><GameProvider>{children}</GameProvider><Analytics /></body>
    </html>
  );
}
