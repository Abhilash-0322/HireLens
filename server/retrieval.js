export function transcriptEvidence(interviews) {
  const evidence = [];
  for (const interview of interviews) {
    let interviewerTurns = [];
    for (const entry of interview.entries ?? []) {
      if (entry.source === 'mic') {
        interviewerTurns.push(entry);
        continue;
      }
      if (entry.source !== 'tab') continue;
      const interviewerQuestion = interviewerTurns.length
        ? interviewerTurns.slice(-3).map(turn => turn.text).join(' ').slice(-1800)
        : interview.question;
      evidence.push({
        id: `${interview.id}:${entry.id}`,
        interviewId: interview.id,
        candidate: interview.name,
        role: interview.role,
        interviewQuestion: interview.question,
        question: interviewerQuestion,
        answer: entry.text,
        time: entry.time,
      });
      interviewerTurns = [];
    }
  }
  return evidence;
}
