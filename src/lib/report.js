import { clock, highlightLabels, isCovered, rubric, speakers } from '../interview.js';

const recommendations = new Set(['strong_hire', 'hire', 'lean_hire', 'no_hire', 'insufficient_data']);
const rubricStatuses = new Set(['demonstrated', 'partial', 'not_observed', 'not_applicable']);

export const RUBRIC_SCORE_MAX = 20;

export function normalizeRubricScore(score, { covered = false } = {}) {
  if (!Number.isFinite(Number(score))) return covered ? 14 : 3;
  let value = Math.round(Number(score));
  if (value > RUBRIC_SCORE_MAX) {
    value = Math.round((value / 100) * RUBRIC_SCORE_MAX);
  }
  return Math.min(RUBRIC_SCORE_MAX, Math.max(0, value));
}

export function coerceInterviewReport(raw, criteria = rubric, entries = [], references = new Map()) {
  const entryIds = new Set(entries.map(entry => entry.id));
  const byId = new Map(criteria.map(item => [item.id, item]));
  const byLabel = new Map(criteria.map(item => [item.label.trim().toLowerCase(), item.id]));
  const rows = Array.isArray(raw?.rubricAssessment) ? raw.rubricAssessment : [];
  const rowByCriterion = new Map();

  function resolveCriterionId(row, index) {
    const candidates = [
      row?.criterionId,
      row?.id,
      row?.criterion,
      row?.label,
    ].map(value => String(value ?? '').trim()).filter(Boolean);
    for (const candidate of candidates) {
      if (byId.has(candidate)) return candidate;
      const fromLabel = byLabel.get(candidate.toLowerCase());
      if (fromLabel) return fromLabel;
    }
    if (rows.length === criteria.length && index < criteria.length) return criteria[index].id;
    return null;
  }

  function mapEntryId(value) {
    if (value == null || value === '') return null;
    const id = String(value).trim();
    return references.get(id) ?? (entryIds.has(id) ? id : null);
  }

  rows.forEach((row, index) => {
    const criterionId = resolveCriterionId(row, index);
    if (!criterionId || rowByCriterion.has(criterionId)) return;
    rowByCriterion.set(criterionId, {
      criterionId,
      status: normalizeStatus(row?.status),
      score: Number(row?.score),
      evidence: typeof row?.evidence === 'string' ? row.evidence : '',
      entryId: mapEntryId(row?.entryId),
      notes: typeof row?.notes === 'string' ? row.notes : '',
    });
  });

  const rubricAssessment = criteria.map(item => rowByCriterion.get(item.id) ?? ({
    criterionId: item.id,
    status: 'not_observed',
    score: 0,
    evidence: '',
    entryId: null,
    notes: '',
  }));

  return {
    summary: String(raw?.summary ?? '').trim() || 'Evaluation summary unavailable.',
    overallScore: Number(raw?.overallScore),
    recommendation: normalizeRecommendation(raw?.recommendation),
    rubricAssessment,
    coverage: {
      askedAndAnswered: sliceStrings(raw?.coverage?.askedAndAnswered),
      askedButMissing: sliceStrings(raw?.coverage?.askedButMissing),
      addressedWithoutPrompt: sliceStrings(raw?.coverage?.addressedWithoutPrompt),
      gaps: sliceStrings(raw?.coverage?.gaps),
    },
    strengths: sliceStrings(raw?.strengths),
    concerns: sliceStrings(raw?.concerns),
    highlights: (raw?.highlights ?? []).map(item => ({
      type: normalizeHighlightType(item?.type),
      quote: String(item?.quote ?? '').trim(),
      insight: String(item?.insight ?? '').trim(),
    })).filter(item => item.quote),
    nextSteps: sliceStrings(raw?.nextSteps),
    generatedAt: typeof raw?.generatedAt === 'string' ? raw.generatedAt : undefined,
  };
}

export function refreshStoredReport(report, criteria, entries, evidence = {}, overrides = {}) {
  if (!report) return null;
  const needsRefresh = report.rubricAssessment?.some(row => Number(row.score) > RUBRIC_SCORE_MAX);
  if (!needsRefresh) return report;
  return normalizeReport(report, criteria, entries, evidence, overrides);
}

export function prepareInterviewReport(raw, criteria, entries, evidence, overrides, references = new Map()) {
  const coerced = coerceInterviewReport(raw, criteria, entries, references);
  const normalized = normalizeReport(coerced, criteria, entries, evidence, overrides);
  if (!validReport(normalized, criteria, entries, [])) {
    return { ok: false, report: normalized };
  }
  return { ok: true, report: normalized };
}

function normalizeStatus(value) {
  const key = String(value ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (rubricStatuses.has(key)) return key;
  if (key.includes('demonstrat')) return 'demonstrated';
  if (key.includes('partial')) return 'partial';
  if (key.includes('applic')) return 'not_applicable';
  if (key.includes('not') && key.includes('observ')) return 'not_observed';
  return 'not_observed';
}

function normalizeRecommendation(value) {
  const key = String(value ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (recommendations.has(key)) return key;
  if (key.includes('strong') && key.includes('hire')) return 'strong_hire';
  if (key.includes('no') && key.includes('hire')) return 'no_hire';
  if (key.includes('lean')) return 'lean_hire';
  if (key.includes('insufficient')) return 'insufficient_data';
  if (key === 'hire' || key.endsWith('_hire')) return 'hire';
  return 'insufficient_data';
}

function normalizeHighlightType(value) {
  const key = String(value ?? '').trim().toLowerCase();
  if (key.includes('flag') || key.includes('red')) return 'flag';
  return 'strong';
}

export function validReport(report, criteria = rubric, entries = [], pins = []) {
  if (!report || typeof report !== 'object') return false;
  const score = report.overallScore;
  if (!Number.isFinite(score) || score < 0 || score > 100) return false;
  if (typeof report.summary !== 'string' || !report.summary.trim() || report.summary.length > 4000) return false;
  if (!recommendations.has(report.recommendation)) return false;
  if (!Array.isArray(report.strengths) || report.strengths.length > 12) return false;
  if (!Array.isArray(report.concerns) || report.concerns.length > 12) return false;
  if (!Array.isArray(report.nextSteps) || report.nextSteps.length > 12) return false;
  if (!report.strengths.every(item => typeof item === 'string' && item.length <= 500)) return false;
  if (!report.concerns.every(item => typeof item === 'string' && item.length <= 500)) return false;
  if (!report.nextSteps.every(item => typeof item === 'string' && item.length <= 500)) return false;
  const coverage = report.coverage;
  if (!coverage || typeof coverage !== 'object') return false;
  for (const key of ['askedAndAnswered', 'askedButMissing', 'addressedWithoutPrompt', 'gaps']) {
    if (!Array.isArray(coverage[key]) || coverage[key].length > 20) return false;
    if (!coverage[key].every(item => typeof item === 'string' && item.length <= 500)) return false;
  }
  const criteriaIds = new Set(criteria.map(item => item.id));
  const entryIds = new Set(entries.map(entry => entry.id));
  const pinQuotes = new Set(pins.map(pin => pin.quote));
  if (!Array.isArray(report.rubricAssessment) || report.rubricAssessment.length !== criteria.length) return false;
  const seen = new Set();
  for (const row of report.rubricAssessment) {
    if (!row || typeof row !== 'object') return false;
    if (!criteriaIds.has(row.criterionId) || seen.has(row.criterionId)) return false;
    seen.add(row.criterionId);
    if (!rubricStatuses.has(row.status)) return false;
    if (!Number.isFinite(row.score) || row.score < 0 || row.score > RUBRIC_SCORE_MAX) return false;
    if (row.notes !== undefined && (typeof row.notes !== 'string' || row.notes.length > 800)) return false;
    if (row.evidence !== undefined && (typeof row.evidence !== 'string' || row.evidence.length > 600)) return false;
    if (row.entryId !== undefined && row.entryId !== null && !entryIds.has(row.entryId)) return false;
  }
  if (!Array.isArray(report.highlights) || report.highlights.length > 16) return false;
  for (const item of report.highlights) {
    if (!item || typeof item !== 'object') return false;
    if (!['strong', 'flag'].includes(item.type)) return false;
    if (typeof item.quote !== 'string' || !item.quote.trim() || item.quote.length > 4000) return false;
    if (typeof item.insight !== 'string' || item.insight.length > 600) return false;
  }
  void pins;
  void pinQuotes;
  if (report.generatedAt !== undefined) {
    if (typeof report.generatedAt !== 'string' || Number.isNaN(Date.parse(report.generatedAt))) return false;
  }
  return seen.size === criteria.length;
}

export function normalizeReport(report, criteria, entries, evidence = {}, overrides = {}) {
  const entryById = new Map(entries.map(entry => [entry.id, entry]));
  const rubricAssessment = criteria.map(item => {
    const match = report.rubricAssessment?.find(row => row.criterionId === item.id);
    const covered = overrides[item.id] ?? Boolean(evidence[item.id]);
    const fallbackStatus = covered ? 'demonstrated' : 'not_observed';
    return {
      criterionId: item.id,
      group: item.group,
      label: item.label,
      status: rubricStatuses.has(match?.status) ? match.status : fallbackStatus,
      score: normalizeRubricScore(match?.score, { covered }),
      evidence: typeof match?.evidence === 'string' ? match.evidence.trim().slice(0, 600) : '',
      entryId: entryIdsHas(entryById, match?.entryId) ? match.entryId
        : evidence[item.id] && entryById.has(evidence[item.id]) ? evidence[item.id] : null,
      notes: typeof match?.notes === 'string' ? match.notes.trim().slice(0, 800) : '',
    };
  });
  const scoreValues = rubricAssessment.map(row => row.score).filter(Number.isFinite);
  const rubricAverage = scoreValues.length
    ? scoreValues.reduce((sum, score) => sum + score, 0) / scoreValues.length
    : 0;
  const inferredOverall = Math.round((rubricAverage / RUBRIC_SCORE_MAX) * 100);
  return {
    summary: report.summary.trim().slice(0, 4000),
    overallScore: Number.isFinite(report.overallScore)
      ? Math.min(100, Math.max(0, Math.round(report.overallScore)))
      : Math.min(100, Math.max(0, inferredOverall)),
    recommendation: recommendations.has(report.recommendation) ? report.recommendation : 'insufficient_data',
    rubricAssessment,
    coverage: {
      askedAndAnswered: sliceStrings(report.coverage?.askedAndAnswered),
      askedButMissing: sliceStrings(report.coverage?.askedButMissing),
      addressedWithoutPrompt: sliceStrings(report.coverage?.addressedWithoutPrompt),
      gaps: sliceStrings(report.coverage?.gaps),
    },
    strengths: sliceStrings(report.strengths, 8),
    concerns: sliceStrings(report.concerns, 8),
    highlights: (report.highlights ?? []).slice(0, 16).map(item => ({
      type: item.type === 'flag' ? 'flag' : 'strong',
      quote: String(item.quote ?? '').trim().slice(0, 4000),
      insight: String(item.insight ?? '').trim().slice(0, 600),
    })).filter(item => item.quote),
    nextSteps: sliceStrings(report.nextSteps, 8),
    generatedAt: report.generatedAt && !Number.isNaN(Date.parse(report.generatedAt))
      ? new Date(report.generatedAt).toISOString()
      : new Date().toISOString(),
  };
}

function entryIdsHas(map, id) {
  return typeof id === 'string' && map.has(id);
}

function sliceStrings(values, max = 12) {
  if (!Array.isArray(values)) return [];
  return values.map(item => String(item ?? '').trim().slice(0, 500)).filter(Boolean).slice(0, max);
}

export const recommendationLabels = {
  strong_hire: 'Strong hire',
  hire: 'Hire',
  lean_hire: 'Lean hire',
  no_hire: 'No hire',
  insufficient_data: 'Needs more signal',
};

export function reportMarkdown(session, aiReport) {
  const criteria = session.rubric?.length ? session.rubric : rubric;
  const lines = [
    '# Candidate evaluation report',
    '',
    `**${session.name}** · ${session.role}`,
    `**Interview question:** ${session.question}`,
    `**Duration:** ${clock(session.elapsed)}`,
    `**Overall score:** ${aiReport.overallScore}/100`,
    `**Recommendation:** ${recommendationLabels[aiReport.recommendation] ?? aiReport.recommendation}`,
    '',
    '## Executive summary',
    aiReport.summary,
    '',
    '## Rubric assessment',
    ...aiReport.rubricAssessment.map(row => {
      const entry = row.entryId ? session.entries.find(item => item.id === row.entryId) : null;
      return `- **${row.group} · ${row.label}** — ${row.status.replace('_', ' ')} (${row.score}/${RUBRIC_SCORE_MAX})${entry ? ` @ ${clock(entry.time)}` : ''}${row.notes ? `\n  ${row.notes}` : ''}`;
    }),
    '',
    '## Question coverage',
    '### Addressed from the prompt',
    ...formatList(aiReport.coverage.askedAndAnswered),
    '### Prompt areas still thin or missing',
    ...formatList(aiReport.coverage.askedButMissing),
    '### Strong points raised without being asked',
    ...formatList(aiReport.coverage.addressedWithoutPrompt),
    '### Gaps to probe in a follow-up',
    ...formatList(aiReport.coverage.gaps),
    '',
    '## Strengths',
    ...formatList(aiReport.strengths),
    '',
    '## Concerns',
    ...formatList(aiReport.concerns),
    '',
    '## Highlights',
    ...(aiReport.highlights.length
      ? aiReport.highlights.map(item => `- ${highlightLabels[item.type]} · “${item.quote}” — ${item.insight}`)
      : session.pins.map(pin => `- ${clock(pin.time)} · ${highlightLabels[pin.type] ?? pin.type} · “${pin.quote}”`)),
    '',
    '## Manual rubric checklist',
    ...criteria.map(item => `- [${isCovered(session, item.id) ? 'x' : ' '}] ${item.group} · ${item.label}`),
    '',
    '## Suggested next steps',
    ...formatList(aiReport.nextSteps),
    '',
    '## Transcript',
    ...session.entries.map(entry => `${clock(entry.time)} · ${speakers[entry.source]}: ${entry.text}`),
  ];
  return lines.join('\n');
}

function formatList(items) {
  return items.length ? items.map(item => `- ${item}`) : ['- —'];
}