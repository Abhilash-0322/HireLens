import test from 'node:test';
import assert from 'node:assert/strict';
import { buildInterviewAskContext, transcriptEvidence } from '../server/retrieval.js';

test('pairs candidate answers with the preceding interviewer question', () => {
  const evidence = transcriptEvidence([{
    id: 'round-a', name: 'Sam Rivera', role: 'Engineer', question: 'Design a checkout service.',
    entries: [
      { id: 'q1', source: 'mic', text: 'How would you set pricing for the service?', time: 8 },
      { id: 'a1', source: 'tab', text: 'We decided to charge $12 per account each month.', time: 21 },
      { id: 'q2', source: 'mic', text: 'How would you handle a failed payment?', time: 31 },
      { id: 'a2', source: 'tab', text: 'I would retry the payment and alert the customer.', time: 42 },
    ],
  }]);
  assert.equal(evidence.length, 2);
  assert.equal(evidence[0].question, 'How would you set pricing for the service?');
  assert.equal(evidence[0].answer, 'We decided to charge $12 per account each month.');
  assert.equal(evidence[1].question, 'How would you handle a failed payment?');
  assert.equal(evidence[0].id, 'round-a:a1');
});

test('packages transcript, highlights, and optional report for Ask AI context', () => {
  const context = buildInterviewAskContext({
    id: 'round-a',
    name: 'Sam Rivera',
    role: 'Engineer',
    question: 'Design a checkout service.',
    elapsed: 42,
    rubric: [{ id: 'architecture', group: 'System design', label: 'Defines components' }],
    pins: [{ type: 'strong', quote: 'We decided to charge $12 per account each month.', time: 21 }],
    evidence: { clarifies: 'a1' },
    followup: { question: 'What about failed payments?', reason: 'Not covered yet.' },
    report: {
      summary: 'Solid pricing discussion; payments failure mode thin.',
      overallScore: 68,
      recommendation: 'lean_hire',
      coverage: { askedAndAnswered: ['Pricing'], askedButMissing: ['Failed payments'], addressedWithoutPrompt: [], gaps: ['Retries'] },
      strengths: ['Asked clarifying questions'],
      concerns: ['Thin on failure handling'],
      rubricAssessment: [{ criterionId: 'architecture', label: 'Defines components', status: 'partial', score: 12, notes: 'Partial', evidence: 'Postgres' }],
    },
    entries: [],
  });
  assert.equal(context.candidate.name, 'Sam Rivera');
  assert.equal(context.evaluationReport.summary, 'Solid pricing discussion; payments failure mode thin.');
  assert.equal(context.evaluationReport.coverage.askedButMissing[0], 'Failed payments');
  assert.equal(context.interviewerHighlights[0].quote.includes('$12'), true);
});

test('keeps every candidate answer as a citation and excludes interviewer-only turns', () => {
  const evidence = transcriptEvidence([{
    id: 'round-a', name: 'Sam Rivera', role: 'Engineer', question: 'Design a checkout service.',
    entries: [
      { id: 'q1', source: 'mic', text: 'How would you set pricing for the service?', time: 8 },
      { id: 'a1', source: 'tab', text: 'We decided to charge $12 per account each month.', time: 21 },
      { id: 'q2', source: 'mic', text: 'What database would you choose?', time: 31 },
      { id: 'a2', source: 'tab', text: 'I would use Postgres for transactions.', time: 42 },
    ],
  }]);
  assert.equal(evidence.length, 2);
  assert.deepEqual(evidence.map(item => item.id), ['round-a:a1', 'round-a:a2']);
  assert.equal(evidence[1].question, 'What database would you choose?');
});
