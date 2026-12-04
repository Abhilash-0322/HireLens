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

export function buildInterviewAskContext(interview) {
  const report = interview.report ?? null;
  return {
    candidate: { name: interview.name, role: interview.role },
    interviewQuestion: interview.question,
    durationSeconds: interview.elapsed,
    rubric: interview.rubric ?? [],
    interviewerHighlights: (interview.pins ?? []).map(pin => ({
      type: pin.type,
      quote: pin.quote,
      time: pin.time,
    })),
    liveCoverage: interview.evidence ?? {},
    suggestedFollowUp: interview.followup ?? null,
    evaluationReport: report ? {
      generatedAt: report.generatedAt ?? null,
      summary: report.summary,
      overallScore: report.overallScore,
      recommendation: report.recommendation,
      coverage: report.coverage,
      strengths: report.strengths,
      concerns: report.concerns,
      rubricAssessment: (report.rubricAssessment ?? []).map(row => ({
        criterionId: row.criterionId,
        label: row.label,
        status: row.status,
        score: row.score,
        notes: row.notes,
        evidence: row.evidence,
      })),
    } : null,
  };
}
