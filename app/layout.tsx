import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Notion to Slides',
  description: 'Convert Notion pages into HTML slide decks using Claude.'
};

interface RootLayoutProps {
  readonly children: React.ReactNode;
}

export default function RootLayout({ children }: RootLayoutProps): JSX.Element {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
