export function serializeChatMessages(messages) {
  return messages
    .filter(message => ['user', 'assistant'].includes(message.role) && (message.text?.trim() || message.error))
    .map(message => ({
      id: message.id,
      role: message.role,
      text: message.text ?? '',
      ...(message.question ? { question: message.question } : {}),
      citations: message.citations ?? [],
      ...(message.stopped ? { stopped: true } : {}),
      ...(message.error ? { error: message.error } : {}),
    }));
}

export function formatThreadTime(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString(undefined, {
    month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
  });
}