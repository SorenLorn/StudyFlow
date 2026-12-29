import type { Metadata } from 'next';
import '@studyflow/ui/tokens.css';
import './globals.css';

export const metadata: Metadata = {
  title: 'StudyFlow',
  description: 'An open-source, AI-powered learning workspace.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
