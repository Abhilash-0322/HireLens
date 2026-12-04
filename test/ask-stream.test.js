import test from 'node:test';
import assert from 'node:assert/strict';
import { readInterviewAskStream } from '../src/lib/ask-stream.js';
import { readableAnswer } from '../src/lib/utils.js';

test('streams ndjson answer events from chunked HTTP bodies', async () => {
  const body = [
    { type: 'delta', text: 'They ' },
    { type: 'delta', text: 'chose Redis.' },
    { type: 'done', answer: 'They chose Redis.', citations: [] },
  ];
  const encoder = new TextEncoder();
  const payload = body.map(event => `${JSON.stringify(event)}\n`).join('');
  const response = new Response(new ReadableStream({
    start(controller) {
      controller.enqueue(encoder.encode(payload.slice(0, 17)));
      controller.enqueue(encoder.encode(payload.slice(17)));
      controller.close();
    },
  }));
  const events = [];
  await readInterviewAskStream(response, event => events.push(event));
  assert.equal(events.length, 3);
  assert.equal(events[0].text, 'They ');
});

test('keeps incomplete citation markers out of the live stream view', () => {
  assert.equal(readableAnswer('The answer is clear [[round-1:a1', { streaming: true }).trimEnd(), 'The answer is clear');
  assert.equal(readableAnswer('The answer is clear [[round-1:a1]].', { streaming: true }), 'The answer is clear.');
  assert.equal(readableAnswer('The answer is clear [[round-1:a1]].', { streaming: false }), 'The answer is clear.');
});