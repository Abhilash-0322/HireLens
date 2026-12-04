import React from 'react';
import { AlertTriangle, Bookmark, CheckCircle2, Flag, Lightbulb, Target, TrendingUp } from 'lucide-react';
import { clock, highlightLabels } from '../interview.js';
import { recommendationLabels, RUBRIC_SCORE_MAX } from '../lib/report.js';
import { ScoreRing } from './ScoreRing.jsx';
import { ScoreBar } from './ScoreBar.jsx';

export function CandidateReport({ session, report, onJumpToEntry, compact = false }) {
  if (!report) return null;
  const recommendationClass = report.recommendation.replaceAll('_', '-');
  return <div className={`report-layout ${compact ? 'compact' : ''}`}>
    <section className="card report-hero">
      <div className="report-hero-grid">
        <div>
          <p className="report-eyebrow">Candidate evaluation</p>
          <h2>{session.name}</h2>
          <p className="report-meta">{session.role} · {clock(session.elapsed)} · {session.question}</p>
          <p className="report-summary">{report.summary}</p>
          <span className={`report-pill ${recommendationClass}`}>{recommendationLabels[report.recommendation] ?? report.recommendation}</span>
        </div>
        <ScoreRing score={report.overallScore} />
      </div>
    </section>

    <div className="report-columns">
      <section className="card report-panel">
        <h3><TrendingUp size={18} /> Rubric scores</h3>
        <div className="report-score-list">
          {report.rubricAssessment.map(row => <ScoreBar
            key={row.criterionId}
            label={`${row.group} · ${row.label}`}
            score={row.score}
            status={row.status}
          />)}
        </div>
      </section>

      <section className="card report-panel">
        <h3><Target size={18} /> Question coverage</h3>
        <CoverageBlock title="Asked and answered" items={report.coverage.askedAndAnswered} tone="good" />
        <CoverageBlock title="Asked but still missing" items={report.coverage.askedButMissing} tone="warn" />
        <CoverageBlock title="Strong without being asked" items={report.coverage.addressedWithoutPrompt} tone="accent" />
        <CoverageBlock title="Gaps to probe" items={report.coverage.gaps} tone="muted" />
      </section>
    </div>

    <div className="report-columns">
      <section className="card report-panel">
        <h3><CheckCircle2 size={18} /> Strengths</h3>
        <BulletList items={report.strengths} />
      </section>
      <section className="card report-panel">
        <h3><AlertTriangle size={18} /> Concerns</h3>
        <BulletList items={report.concerns} />
      </section>
    </div>

    <section className="card report-panel">
      <h3><Bookmark size={18} /> Evidence & highlights</h3>
      <div className="report-evidence-list">
        {report.rubricAssessment.filter(row => row.notes || row.evidence).map(row => <article key={row.criterionId} className="report-evidence-item">
          <div className="report-evidence-head">
            <strong>{row.label}</strong>
            <span>{row.status.replaceAll('_', ' ')} · {row.score}/{RUBRIC_SCORE_MAX}</span>
          </div>
          {row.evidence && <p>“{row.evidence}”</p>}
          {row.notes && <small>{row.notes}</small>}
          {row.entryId && onJumpToEntry && <button type="button" className="text-button" onClick={() => onJumpToEntry(row.entryId)}>Open transcript @ {clock(session.entries.find(entry => entry.id === row.entryId)?.time ?? 0)}</button>}
        </article>)}
      </div>
      {!!report.highlights.length && <div className="report-highlight-grid">
        {report.highlights.map((item, index) => <article key={`${item.quote}-${index}`} className={`report-highlight ${item.type}`}>
          <span className={`pin-label ${item.type}`}>{item.type === 'strong' ? <Bookmark size={14} /> : <Flag size={14} />}{highlightLabels[item.type]}</span>
          <p>“{item.quote}”</p>
          <small>{item.insight}</small>
        </article>)}
      </div>}
    </section>

    <section className="card report-panel">
      <h3><Lightbulb size={18} /> Suggested next steps</h3>
      <BulletList items={report.nextSteps} />
    </section>
  </div>;
}

function CoverageBlock({ title, items, tone }) {
  return <div className={`coverage-block ${tone}`}>
    <h4>{title}</h4>
    <BulletList items={items} empty="Nothing noted." />
  </div>;
}

function BulletList({ items, empty = '—' }) {
  if (!items?.length) return <p className="report-empty-line">{empty}</p>;
  return <ul className="report-bullets">{items.map(item => <li key={item}>{item}</li>)}</ul>;
}