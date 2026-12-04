import test from 'node:test';
import assert from 'node:assert/strict';
import {
  coerceInterviewReport,
  normalizeReport,
  normalizeRubricScore,
  prepareInterviewReport,
  refreshStoredReport,
  reportMarkdown,
  RUBRIC_SCORE_MAX,
  validReport,
} from '../src/lib/report.js';
import { rubric, sample } from '../src/interview.js';

test('validates and normalizes structured interview reports', () => {
  const raw = {
    summary: 'The candidate clarified requirements and proposed a coherent design.',
    overallScore: 74,
    recommendation: 'hire',
    rubricAssessment: rubric.map((item, index) => ({
      criterionId: item.id,
      status: index < 3 ? 'demonstrated' : 'not_observed',
      score: index < 3 ? 16 : 4,
      evidence: index === 0 ? 'I would use a token bucket.' : '',
      entryId: index === 0 ? 's4' : null,
      notes: 'Observed in transcript.',
    })),
    coverage: {
      askedAndAnswered: ['Distributed enforcement approach'],
      askedButMissing: ['Failure handling for Redis'],
      addressedWithoutPrompt: ['Clarifying limits before design'],
      gaps: ['Back-pressure behavior'],
    },
    strengths: ['Structured thinking'],
    concerns: ['Limited failure-mode detail'],
    highlights: [{ type: 'strong', quote: sample.pins[0].quote, insight: 'Asked clarifying questions early.' }],
    nextSteps: ['Run architecture follow-up on Redis outage behavior'],
  };
  assert.equal(validReport(raw, rubric, sample.entries, sample.pins), true);
  const normalized = normalizeReport(raw, rubric, sample.entries, sample.evidence, sample.overrides);
  assert.equal(normalized.rubricAssessment.length, rubric.length);
  assert.equal(normalized.rubricAssessment[0].group, rubric[0].group);
  const markdown = reportMarkdown({ ...sample, report: normalized }, normalized);
  assert.ok(markdown.includes('Candidate evaluation report'));
  assert.ok(markdown.includes('Failure handling for Redis'));
});

test('normalizes rubric scores on a 0-20 scale and converts legacy 0-100 values', () => {
  assert.equal(normalizeRubricScore(76), 15);
  assert.equal(normalizeRubricScore(6), 6);
  assert.equal(normalizeRubricScore(undefined, { covered: true }), 14);
  const legacy = {
    summary: 'Legacy report.',
    overallScore: 70,
    recommendation: 'hire',
    rubricAssessment: rubric.map(item => ({
      criterionId: item.id,
      status: 'partial',
      score: 68,
      notes: 'Legacy',
    })),
    coverage: { askedAndAnswered: [], askedButMissing: [], addressedWithoutPrompt: [], gaps: [] },
    strengths: [],
    concerns: [],
    highlights: [],
    nextSteps: [],
  };
  const refreshed = refreshStoredReport(legacy, rubric, sample.entries, sample.evidence, sample.overrides);
  assert.ok(refreshed.rubricAssessment.every(row => row.score <= RUBRIC_SCORE_MAX));
  assert.equal(refreshed.rubricAssessment[0].score, 14);
});

test('coerces malformed Gemini report payloads before validation', () => {
  const references = new Map(sample.entries.map((entry, index) => [String(index + 1), entry.id]));
  const messy = {
    summary: '  Candidate showed structure.  ',
    overallScore: '71',
    recommendation: 'Lean Hire',
    rubricAssessment: rubric.map((item, index) => ({
      criterionId: index === 0 ? item.label : item.id,
      status: index < 2 ? 'Demonstrated' : 'Not observed',
      score: index < 2 ? '15' : 4,
      evidence: index === 0 ? 'token bucket' : undefined,
      entryId: index === 0 ? '4' : null,
      notes: index === 0 ? 'Clear answer.' : undefined,
    })),
    coverage: { askedAndAnswered: ['algorithm choice'], askedButMissing: ['Redis failure handling'] },
    strengths: ['Clarifying question'],
    concerns: ['Limited depth'],
    highlights: [{ type: 'Strong Signal', quote: sample.pins[0].quote, insight: 'Clarifies first.' }],
    nextSteps: ['Follow up on outages'],
  };
  const prepared = prepareInterviewReport(messy, rubric, sample.entries, sample.evidence, sample.overrides, references);
  assert.equal(prepared.ok, true);
  assert.equal(prepared.report.recommendation, 'lean_hire');
  assert.equal(prepared.report.rubricAssessment[0].criterionId, rubric[0].id);
  assert.equal(prepared.report.rubricAssessment[0].status, 'demonstrated');
  assert.equal(prepared.report.rubricAssessment[0].entryId, 's4');
  assert.deepEqual(prepared.report.coverage.addressedWithoutPrompt, []);
});

test('fills missing rubric rows positionally when Gemini returns the wrong criterion ids', () => {
  const references = new Map([['2', 's4']]);
  const messy = {
    summary: 'Report body',
    overallScore: 66,
    recommendation: 'hire',
    rubricAssessment: rubric.map((_item, index) => ({
      criterionId: `wrong-${index}`,
      status: index === 1 ? 'partial' : 'not_observed',
      score: 40 + index,
      notes: 'Filled by index',
    })),
    coverage: { askedAndAnswered: [], askedButMissing: [], addressedWithoutPrompt: [], gaps: [] },
    strengths: [],
    concerns: [],
    highlights: [],
    nextSteps: [],
  };
  const coerced = coerceInterviewReport(messy, rubric, sample.entries, references);
  assert.equal(coerced.rubricAssessment.length, rubric.length);
  assert.equal(coerced.rubricAssessment[1].status, 'partial');
  assert.equal(validReport(normalizeReport(coerced, rubric, sample.entries, {}, {}), rubric, sample.entries, []), true);
});

test('rejects reports that reference unknown transcript rows', () => {
  const raw = {
    summary: 'Short summary for test coverage.',
    overallScore: 55,
    recommendation: 'lean_hire',
    rubricAssessment: rubric.map(item => ({
      criterionId: item.id,
      status: 'partial',
      score: 55,
      entryId: 'missing-row',
      notes: 'Test',
    })),
    coverage: { askedAndAnswered: [], askedButMissing: [], addressedWithoutPrompt: [], gaps: [] },
    strengths: [],
    concerns: [],
    highlights: [],
    nextSteps: [],
  };
  assert.equal(validReport(raw, rubric, sample.entries, sample.pins), false);
});