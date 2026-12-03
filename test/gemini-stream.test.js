import test from 'node:test';
import assert from 'node:assert/strict';
import { formatInterviewAnswer, geminiTextChunks } from '../server/gemini.js';

test('reads Gemini SSE text even when event boundaries split across network chunks', async () => {
  const events = [
    `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Candidate chose ' }] } }] })}\r\n\r\n`,
    `data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: 'a cache [[round-1:a1]]' }] } }] })}\r\n\r\n`,
  ].join('');
  const encoder = new TextEncoder();
  const chunks = [events.slice(0, 23), events.slice(23, 81), events.slice(81)];
  const response = new Response(new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(encoder.encode(chunk));
      controller.close();
    },
  }));
  const received = [];
  for await (const text of geminiTextChunks(response)) received.push(text);
  assert.deepEqual(received, ['Candidate chose ', 'a cache [[round-1:a1]]']);
});

test('removes inline source markers and returns only known transcript citations', () => {
  const source = { id: 'round-1:a1', answer: 'I would add a cache.' };
  const result = formatInterviewAnswer('They suggested a cache. [[round-1:a1]] Unsupported detail. [[missing]]', [source]);
  assert.equal(result.answer, 'They suggested a cache. Unsupported detail.');
  assert.deepEqual(result.citations, [source]);
});
