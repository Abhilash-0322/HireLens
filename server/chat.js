export const CHAT_MESSAGE_ROLES = new Set(['user', 'assistant']);

export function validChatMessage(message) {
  if (!message || typeof message !== 'object') return false;
  if (typeof message.id !== 'string' || !message.id || message.id.length > 80) return false;
  if (!CHAT_MESSAGE_ROLES.has(message.role)) return false;
  if (typeof message.text !== 'string' || message.text.length > 8000) return false;
  if (message.question !== undefined && (typeof message.question !== 'string' || message.question.length > 500)) return false;
  if (message.error !== undefined && (typeof message.error !== 'string' || message.error.length > 500)) return false;
  if (message.citations !== undefined && (!Array.isArray(message.citations) || message.citations.length > 24)) return false;
  return true;
}

export function validChatMessages(messages) {
  return Array.isArray(messages) && messages.length <= 80 && messages.every(validChatMessage);
}

export function threadTitleFromMessages(messages, fallback = 'Interview Q&A') {
  const firstQuestion = messages.find(message => message.role === 'user' && message.text?.trim());
  return firstQuestion ? firstQuestion.text.trim().slice(0, 72) : fallback;
}

export function toThreadSummary(thread) {
  const messages = thread.messages ?? [];
  const firstQuestion = messages.find(message => message.role === 'user');
  const last = messages.at(-1);
  return {
    id: thread.threadId,
    title: thread.title || threadTitleFromMessages(messages),
    updatedAt: thread.updatedAt ? new Date(thread.updatedAt).toISOString() : null,
    preview: last?.text?.trim().slice(0, 120) || '',
    messageCount: messages.length,
  };
}

export function toThreadDetail(thread) {
  return {
    ...toThreadSummary(thread),
    messages: (thread.messages ?? []).map(message => ({
      id: message.id,
      role: message.role,
      text: message.text,
      question: message.question ?? undefined,
      citations: message.citations ?? [],
      stopped: Boolean(message.stopped),
      error: message.error ?? undefined,
    })),
  };
}