import { readableAnswer } from './utils.js';

export async function readInterviewAskStream(response, onEvent) {
  if (!response.body) throw new Error('Streaming is unavailable in this browser.');
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  while (true) {
    const { value, done } = await reader.read();
    buffer += decoder.decode(value, { stream: !done });
    const batch = [];
    let index;
    while ((index = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, index).trim();
      buffer = buffer.slice(index + 1);
      if (line) batch.push(JSON.parse(line));
    }
    for (const event of batch) onEvent(event);
    if (done) break;
  }
  if (buffer.trim()) onEvent(JSON.parse(buffer.trim()));
}

export function createAskStreamPainter(update, answerId) {
  let draft = '';
  let frame = null;
  const paint = () => {
    frame = null;
    update(answerId, { text: readableAnswer(draft, { streaming: true }), streaming: true });
  };
  return {
    push(chunk) {
      if (!chunk) return;
      draft += chunk;
      if (!frame) frame = requestAnimationFrame(paint);
    },
    finalText() {
      if (frame) cancelAnimationFrame(frame);
      frame = null;
      return draft;
    },
    cancel() {
      if (frame) cancelAnimationFrame(frame);
      frame = null;
    },
  };
}