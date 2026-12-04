import React, { useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import { downloadReportPdf } from '../lib/download-report-pdf.jsx';

export function ExportReportPdfButton({ session, report, disabled, onComplete, onError, className = 'button secondary' }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleExport() {
    setLoading(true);
    setError('');
    try {
      const filename = await downloadReportPdf(session, report);
      onComplete?.(filename);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not export PDF.';
      setError(message);
      onError?.(message);
    } finally {
      setLoading(false);
    }
  }

  return <div className="export-pdf-wrap">
    <button type="button" className={className} disabled={disabled || loading || !report} onClick={() => void handleExport()}>
      {loading ? <><Loader2 size={16} className="spin" /> Exporting…</> : <><Download size={16} /> Download report PDF</>}
    </button>
    {error && <p className="export-pdf-error" role="alert">{error}</p>}
  </div>;
}