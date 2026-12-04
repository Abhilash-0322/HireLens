import { reportPdfFilename } from './report-filename.js';

export async function downloadReportPdf(session, report) {
  if (!session || !report) throw new Error('Generate a report before exporting PDF.');
  const [{ pdf }, { InterviewReportDocument }] = await Promise.all([
    import('@react-pdf/renderer'),
    import('../components/pdf/InterviewReportDocument.jsx'),
  ]);
  const blob = await pdf(<InterviewReportDocument session={session} report={report} />).toBlob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = reportPdfFilename(session.name);
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return reportPdfFilename(session.name);
}