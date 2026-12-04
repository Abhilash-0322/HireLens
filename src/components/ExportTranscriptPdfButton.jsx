import React, { useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import { downloadTranscriptPdf } from '../lib/download-transcript-pdf.jsx';

export function ExportTranscriptPdfButton({ session, disabled, onComplete, onError, className = 'button secondary export-transcript-pdf' }) {
  const [loading, setLoading] = useState(false);

  async function handleExport() {
    setLoading(true);
    try {
      const filename = await downloadTranscriptPdf(session);
      onComplete?.(filename);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not export transcript PDF.';
      onError?.(message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <button type="button" className={className} disabled={disabled || loading} onClick={() => void handleExport()}>
      {loading ? <><Loader2 size={17} className="spin" /> Exporting…</> : <><Download size={17} /> Export transcript PDF</>}
    </button>
  );
}