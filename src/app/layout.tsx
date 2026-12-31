import '@fontsource-variable/archivo/wdth.css';
import type { Metadata, Viewport } from 'next';
import { AppShell } from '@/components/shell/AppShell';
import './globals.css';

export const metadata: Metadata = {
  title: '2027 — Second Brain',
  description: 'Private 2027 planning, learning, training, content, clients, career, budget, and agents workspace.',
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
};

export const viewport: Viewport = {
  themeColor: '#0B0908',
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="bg-ink text-text antialiased">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
