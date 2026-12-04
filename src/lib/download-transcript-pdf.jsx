import { transcriptPdfFilename } from './report-filename.js';

export async function downloadTranscriptPdf(session) {
  if (!session?.entries?.length) throw new Error('Add transcript content before exporting PDF.');
  const [{ pdf }, { TranscriptScorecardDocument }] = await Promise.all([
    import('@react-pdf/renderer'),
    import('../components/pdf/TranscriptScorecardDocument.jsx'),
  ]);
  const blob = await pdf(<TranscriptScorecardDocument session={session} />).toBlob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = transcriptPdfFilename(session.name);
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return transcriptPdfFilename(session.name);
}