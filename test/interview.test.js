import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAnalysis } from '../server/gemini.js';
import { speechBoundaries } from '../server/speech.js';
import { clock, isCovered, reportText, resolveMomentEntryId, rubric, sample, validRubric } from '../src/interview.js';

test('evidence only links known criteria to candidate utterances', () => {
  const result = validateAnalysis({ evidence: [
    { criterion: 'architecture', entryId: 's4' },
    { criterion: 'edge-cases', entryId: 's1' },
    { criterion: 'clarifies', entryId: 'made-up' },
    { criterion: 'unknown', entryId: 's2' },
  ], followup: { question: ' What happens during a failover? ', reason: ' Availability. ' } }, sample.entries);
  assert.deepEqual(result, {
    evidence: { architecture: 's4' },
    followup: { question: 'What happens during a failover?', reason: 'Availability.' },
  });
});

test('validates custom rubric criteria and constrains live evidence to those criteria', () => {
  const custom = [
    { id: 'custom-cache', group: 'Reliability', label: 'Explains cache invalidation' },
    { id: 'custom-scale', group: 'Scalability', label: 'Plans for traffic growth' },
  ];
  assert.equal(validRubric(custom), true);
  assert.equal(validRubric([{ ...custom[0] }, { ...custom[0] }]), false);
  assert.equal(validRubric([{ ...custom[0], label: '' }]), false);
  const result = validateAnalysis({ evidence: [
    { criterion: 'custom-cache', entryId: 's4' },
    { criterion: 'architecture', entryId: 's4' },
  ], followup: null }, sample.entries, custom);
  assert.deepEqual(result.evidence, { 'custom-cache': 's4' });
  const report = reportText({ ...sample, rubric: custom });
  assert.ok(report.includes('Reliability · Explains cache invalidation'));
  assert.ok(!report.includes(rubric[0].label));
});

test('interviewer overrides win over Gemini evidence', () => {
  const session = { ...sample, overrides: { architecture: false, tradeoffs: true } };
  assert.equal(isCovered(session, 'architecture'), false);
  assert.equal(isCovered(session, 'tradeoffs'), true);
  assert.equal(isCovered(session, 'explains'), true);
  assert.equal(isCovered(session, 'edge-cases'), false);
});

test('live moment pins resolve to the nearest transcript segment by timestamp', () => {
  const session = { entries: sample.entries, pins: [] };
  assert.equal(resolveMomentEntryId(session, { time: 18, entryId: 's2' }), 's2');
  assert.equal(resolveMomentEntryId(session, { time: 25, entryId: '' }), 's2');
  assert.equal(resolveMomentEntryId(session, { time: 4, entryId: '' }), 's1');
});

test('scorecard export retains exact highlights and utterance timestamps', () => {
  const report = reportText(sample);
  assert.equal(clock(3661), '61:01');
  assert.ok(report.includes(`00:18 · Strong Signal · “${sample.pins[0].quote}”`));
  assert.ok(report.includes(`00:54 · Candidate: ${sample.entries.at(-1).text}`));
  assert.ok(report.includes(sample.followup.question));
});

test('opens speech with lead-in audio and flushes each utterance once', () => {
  const messages = [];
  const voice = Buffer.alloc(3200);
  const silence = Buffer.alloc(3200);
  for (let i = 0; i < voice.length; i += 2) voice.writeInt16LE(1500, i);
  const speech = speechBoundaries(message => messages.push(message));
  speech.push(silence);
  assert.equal(messages.length, 0);
  speech.push(voice);
  assert.deepEqual(messages[0], { activityStart: {} });
  assert.equal(messages[1].audio.data, silence.toString('base64'));
  for (let i = 0; i < 10; i += 1) speech.push(silence);
  speech.finish();
  assert.deepEqual(messages.filter(m => m.activityEnd), [{ activityEnd: {} }]);
  speech.push(voice);
  speech.finish();
  assert.equal(messages.filter(m => m.activityStart).length, 2);
  assert.equal(messages.filter(m => m.activityEnd).length, 2);
});
