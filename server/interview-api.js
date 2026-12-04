import { refreshStoredReport } from '../src/lib/report.js';
import { rubric } from '../src/interview.js';

export function toInterview(interview) {
  const criteria = interview.rubric?.length ? interview.rubric : rubric;
  const entries = interview.entries ?? [];
  const evidence = interview.evidence ?? {};
  const overrides = interview.overrides ?? {};
  return {
    id: interview.interviewId,
    name: interview.name,
    role: interview.role,
    question: interview.question,
    rubric: criteria,
    elapsed: interview.elapsed,
    entries,
    pins: interview.pins ?? [],
    evidence,
    overrides,
    followup: interview.followup ?? null,
    report: refreshStoredReport(interview.report, criteria, entries, evidence, overrides),
    reportGeneratedAt: interview.reportGeneratedAt ? new Date(interview.reportGeneratedAt).toISOString() : null,
    status: 'done',
  };
}

export function plainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function validEntry(entry) {
  return plainObject(entry) && typeof entry.id === 'string' && entry.id.length <= 80
    && ['mic', 'tab'].includes(entry.source) && typeof entry.text === 'string' && entry.text.length <= 4000
    && Number.isFinite(entry.time) && entry.time >= 0;
}

export function validPin(pin) {
  return plainObject(pin) && typeof pin.id === 'string' && pin.id.length <= 80
    && ['strong', 'flag', 'moment'].includes(pin.type) && typeof pin.entryId === 'string'
    && typeof pin.quote === 'string' && pin.quote.length <= 4000
    && Number.isFinite(pin.time) && pin.time >= 0;
}