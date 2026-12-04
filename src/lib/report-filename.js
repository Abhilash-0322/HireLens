export function reportFileSlug(name) {
  return String(name ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'candidate';
}

export function reportPdfFilename(name) {
  return `hirelens-report-${reportFileSlug(name)}.pdf`;
}

export function transcriptPdfFilename(name) {
  return `hirelens-transcript-${reportFileSlug(name)}.pdf`;
}