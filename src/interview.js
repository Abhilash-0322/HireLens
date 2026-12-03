export const rubric = [
  { id: 'architecture', group: 'System design', label: 'Defines components and data flow' },
  { id: 'tradeoffs', group: 'System design', label: 'Explains trade-offs and failure modes' },
  { id: 'complexity', group: 'Data structures & algorithms', label: 'Chooses appropriate structures and explains complexity' },
  { id: 'edge-cases', group: 'Data structures & algorithms', label: 'Identifies edge cases' },
  { id: 'clarifies', group: 'Communication', label: 'Clarifies requirements and assumptions' },
  { id: 'explains', group: 'Communication', label: 'Explains reasoning clearly' },
];

export const speakers = { mic: 'Interviewer', tab: 'Candidate' };
export const highlightLabels = { strong: 'Strong Signal', flag: 'Red Flag' };

export function clock(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  return [Math.floor(whole / 60), whole % 60].map(part => String(part).padStart(2, '0')).join(':');
}

export const sample = {
  id: 'sample',
  demo: true,
  name: 'Jordan Lee',
  role: 'Senior Backend Engineer',
  question: 'Design a rate limiter for a public API.',
  elapsed: 84,
  entries: [
    { id: 's1', source: 'mic', time: 4, text: 'Let’s design a rate limiter for a public API. How would you approach it if we need to support multiple API servers?' },
    { id: 's2', source: 'tab', time: 18, text: 'Before I pick an algorithm, are we limiting per user or per API key? And do we need to allow short bursts above the steady rate?' },
    { id: 's3', source: 'mic', time: 38, text: 'Let’s use API keys. Short bursts are fine, but the limit needs to apply across all our servers.' },
    { id: 's4', source: 'tab', time: 54, text: 'I’d use a token bucket for each API key. Each API server would check the bucket in Redis before forwarding the request. An atomic update would keep concurrent requests from spending the same token.' },
  ],
  pins: [{ id: 'p1', entryId: 's2', type: 'strong', time: 18, quote: 'Before I pick an algorithm, are we limiting per user or per API key?' }],
  evidence: { architecture: 's4', clarifies: 's2', explains: 's4' },
  overrides: {},
  followup: { question: 'What should happen to incoming requests if Redis is temporarily unavailable?', reason: 'The design depends on Redis, and the failure behavior is still open.' },
};

export function isCovered(session, id) {
  return session.overrides[id] ?? Boolean(session.evidence[id]);
}

export function reportText(session) {
  return [
    '# Interview scorecard',
    session.name, session.role, session.question, `Duration: ${clock(session.elapsed)}`,
    '', '## Rubric',
    ...rubric.map(item => {
      const evidence = session.entries.find(entry => entry.id === session.evidence[item.id]);
      return `- [${isCovered(session, item.id) ? 'x' : ' '}] ${item.group} · ${item.label}${
        evidence ? ` (transcript ${clock(evidence.time)})` : ''
      }`;
    }),
    '', '## Highlights',
    ...session.pins.map(pin => `- ${clock(pin.time)} · ${highlightLabels[pin.type]} · “${pin.quote}”`),
    '', '## Follow-up',
    session.followup?.question ?? '—',
    '', '## Transcript',
    ...session.entries.map(entry => `${clock(entry.time)} · ${speakers[entry.source]}: ${entry.text}`),
  ].join('\n');
}
