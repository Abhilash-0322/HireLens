import test from 'node:test';
import assert from 'node:assert/strict';
import { threadTitleFromMessages, toThreadSummary, validChatMessages } from '../server/chat.js';

test('validates persisted chat transcripts', () => {
  const messages = [
    { id: 'user-1', role: 'user', text: 'What did they say about caching?' },
    { id: 'answer-1', role: 'assistant', text: 'They mentioned TTL.', question: 'What did they say about caching?', citations: [] },
  ];
  assert.equal(validChatMessages(messages), true);
  assert.equal(validChatMessages([...messages, { id: 'x', role: 'assistant', text: 'a'.repeat(8001) }]), false);
});

test('summarizes chat threads for the history sidebar', () => {
  const summary = toThreadSummary({
    threadId: 'thread-1',
    title: '',
    updatedAt: new Date('2026-01-02T10:00:00Z'),
    messages: [
      { id: 'user-1', role: 'user', text: 'How did they handle failures?' },
      { id: 'answer-1', role: 'assistant', text: 'They did not discuss Redis outages in depth.' },
    ],
  });
  assert.equal(summary.id, 'thread-1');
  assert.equal(summary.title, 'How did they handle failures?');
  assert.equal(summary.messageCount, 2);
  assert.equal(summary.preview.includes('Redis outages'), true);
});