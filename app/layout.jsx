import '../src/styles.css';

export const metadata = {
  title: 'HireLens — Live interview notes in your browser',
  description: 'Record from mic or meeting tab, stream live transcription, and share interview notes — no install.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}