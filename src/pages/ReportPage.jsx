import React from 'react';
import { Download, Loader2, Sparkles } from 'lucide-react';
import { CandidateReport } from '../components/CandidateReport.jsx';
import { ExportReportPdfButton } from '../components/ExportReportPdfButton.jsx';
import { initials } from '../lib/utils.js';
import { clock } from '../interview.js';

export function ReportPage({
  history,
  session,
  reportInterviewId,
  setReportInterviewId,
  reportState,
  onGenerate,
  onExport,
  onOpenInterview,
  onJumpToEntry,
  configured,
  onAnnounce,
}) {
  const selected = reportInterviewId === 'current'
    ? session
    : history.find(item => item.id === reportInterviewId) ?? (reportInterviewId === session.id ? session : null);
  const report = selected?.report ?? null;
  const canGenerate = Boolean(selected?.entries?.some(entry => entry.source === 'tab'));

  return <div className="page report-page">
    <div className="page-title">
      <div>
        <h1>Candidate report</h1>
        <p>LLM evaluation against the interview question, rubric, and transcript.</p>
      </div>
      <div className="report-export-toolbar">
        <button type="button" className="button secondary export" disabled={!report || !selected} onClick={() => onExport(selected, report)}>
          <Download size={17} /> Export Markdown
        </button>
        <ExportReportPdfButton
          session={selected}
          report={report}
          disabled={!selected}
          onComplete={() => onAnnounce?.('PDF report downloaded')}
          onError={message => onAnnounce?.(message)}
        />
      </div>
    </div>

    <section className="card qa-context" aria-label="Report context">
      <label>
        <span>Interview</span>
        <select aria-label="Interview for report" value={reportInterviewId} onChange={event => setReportInterviewId(event.target.value)}>
          <option value="current">Current scorecard · {session.name}</option>
          {history.filter(item => item.id !== session.id).map(item => <option key={item.id} value={item.id}>{item.name} · {item.role}</option>)}
        </select>
      </label>
      {selected ? <div className="qa-context-details">
        <span className="id-avatar">{initials(selected.name)}</span>
        <span><strong>{selected.name}</strong><small>{selected.role}</small></span>
        <span className="qa-context-stat">{selected.entries.length} segments · {clock(selected.elapsed)}</span>
      </div> : <p className="qa-context-empty">Choose a saved interview to review or generate a report.</p>}
      <div className="report-action-row">
        <button type="button" className="button primary" disabled={reportState.pending || !canGenerate || configured === false} onClick={() => onGenerate(selected)}>
          {reportState.pending ? <><Loader2 size={16} className="spin" /> Generating…</> : <><Sparkles size={16} /> {report ? 'Regenerate report' : 'Generate report'}</>}
        </button>
        {selected && onOpenInterview && <button type="button" className="button secondary" onClick={() => onOpenInterview(selected)}>Open scorecard</button>}
      </div>
    </section>

    {configured === false && <p className="error-note" role="alert">Set GEMINI_API_KEY on the server to generate AI reports.</p>}
    {reportState.error && <p className="error-note" role="alert">{reportState.error}</p>}
    {!canGenerate && selected && <p className="followup-message">Add candidate answers to the transcript before generating a report.</p>}

    {report && selected && <CandidateReport session={selected} report={report} onJumpToEntry={onJumpToEntry} />}
    {!report && !reportState.pending && canGenerate && <section className="card report-placeholder">
      <Sparkles size={28} />
      <h2>Generate a hiring report</h2>
      <p>HireLens compares what the prompt asked for, what the candidate covered, and how they performed on each rubric criterion.</p>
    </section>}
  </div>;
}