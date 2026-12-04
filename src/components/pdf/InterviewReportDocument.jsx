import React from 'react';
import { Document, Page, Text, View, StyleSheet } from '@react-pdf/renderer';
import { clock, highlightLabels, speakers } from '../../interview.js';
import { recommendationLabels, RUBRIC_SCORE_MAX } from '../../lib/report.js';

const palette = {
  ink: '#182338',
  muted: '#64728a',
  line: '#e5eaf2',
  blue: '#354ee8',
  blueSoft: '#edf0ff',
  hero: '#17264e',
  success: '#19a974',
  warning: '#d9a20a',
  danger: '#d15574',
  white: '#ffffff',
  panel: '#fafbff',
};

const styles = StyleSheet.create({
  page: {
    paddingTop: 36,
    paddingBottom: 48,
    paddingHorizontal: 40,
    fontFamily: 'Helvetica',
    fontSize: 9.5,
    color: palette.ink,
    backgroundColor: palette.white,
  },
  header: {
    marginHorizontal: -40,
    marginTop: -36,
    paddingHorizontal: 40,
    paddingVertical: 22,
    backgroundColor: palette.hero,
    marginBottom: 18,
  },
  brand: {
    fontSize: 20,
    fontFamily: 'Helvetica-Bold',
    color: palette.white,
  },
  brandAccent: { color: '#93a8ff' },
  tagline: {
    marginTop: 4,
    fontSize: 8.5,
    color: '#b9c6e5',
  },
  heroRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 16,
    marginBottom: 14,
  },
  heroCopy: { flex: 1, paddingRight: 12 },
  eyebrow: {
    fontSize: 8,
    fontFamily: 'Helvetica-Bold',
    color: palette.blue,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    marginBottom: 5,
  },
  candidateName: {
    fontSize: 20,
    fontFamily: 'Helvetica-Bold',
    color: palette.ink,
    marginBottom: 4,
  },
  meta: {
    fontSize: 9,
    color: palette.muted,
    lineHeight: 1.45,
    marginBottom: 10,
  },
  summaryBox: {
    backgroundColor: palette.blueSoft,
    borderRadius: 6,
    padding: 10,
    marginBottom: 8,
  },
  summaryText: {
    fontSize: 9.5,
    lineHeight: 1.55,
    color: '#33415d',
  },
  pill: {
    alignSelf: 'flex-start',
    marginTop: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
    fontSize: 8.5,
    fontFamily: 'Helvetica-Bold',
  },
  scoreCircle: {
    width: 78,
    height: 78,
    borderRadius: 39,
    borderWidth: 6,
    borderColor: palette.blue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scoreValue: {
    fontSize: 24,
    fontFamily: 'Helvetica-Bold',
    color: palette.ink,
  },
  scoreLabel: {
    fontSize: 8,
    color: palette.muted,
    marginTop: 2,
  },
  sectionTitle: {
    marginTop: 14,
    marginBottom: 8,
    fontSize: 11,
    fontFamily: 'Helvetica-Bold',
    color: palette.blue,
    paddingBottom: 4,
    borderBottomWidth: 2,
    borderBottomColor: '#c5ceff',
  },
  twoCol: { flexDirection: 'row', gap: 14 },
  col: { flex: 1 },
  panel: {
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 6,
    padding: 10,
    marginBottom: 8,
    backgroundColor: palette.panel,
  },
  panelTitle: {
    fontSize: 9.5,
    fontFamily: 'Helvetica-Bold',
    color: palette.ink,
    marginBottom: 8,
  },
  scoreRow: { marginBottom: 7 },
  scoreHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 3,
    gap: 8,
  },
  scoreName: { flex: 1, fontSize: 8.5, color: '#4f5d78' },
  scoreStatus: { fontSize: 8, color: palette.muted, textTransform: 'capitalize' },
  scoreTrack: {
    height: 6,
    borderRadius: 99,
    backgroundColor: '#e6ebf5',
    overflow: 'hidden',
  },
  scoreFill: {
    height: 6,
    borderRadius: 99,
    backgroundColor: palette.blue,
  },
  coverageTitle: {
    fontSize: 8.5,
    fontFamily: 'Helvetica-Bold',
    color: '#5d6a83',
    marginTop: 6,
    marginBottom: 4,
  },
  bulletItem: { flexDirection: 'row', marginBottom: 4, gap: 6 },
  bulletDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    marginTop: 4,
    backgroundColor: palette.blue,
  },
  bulletText: { flex: 1, fontSize: 9, lineHeight: 1.45, color: '#3d4c67' },
  evidenceItem: {
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 5,
    padding: 8,
    marginBottom: 6,
    backgroundColor: palette.white,
  },
  evidenceHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
    gap: 8,
  },
  evidenceLabel: { fontSize: 9, fontFamily: 'Helvetica-Bold' },
  evidenceMeta: { fontSize: 8, color: palette.muted },
  quote: { fontSize: 9, lineHeight: 1.45, color: '#2f3f61', marginBottom: 3 },
  note: { fontSize: 8.5, color: '#6d7b93', lineHeight: 1.4 },
  highlight: {
    borderWidth: 1,
    borderColor: palette.line,
    borderRadius: 5,
    padding: 8,
    marginBottom: 6,
    backgroundColor: palette.white,
  },
  highlightStrong: { borderColor: '#ccefe0', backgroundColor: '#f6fcf9' },
  highlightFlag: { borderColor: '#f2d4d9', backgroundColor: '#fff8f9' },
  highlightType: {
    fontSize: 8,
    fontFamily: 'Helvetica-Bold',
    color: '#0d7652',
    marginBottom: 4,
  },
  footer: {
    position: 'absolute',
    bottom: 22,
    left: 40,
    right: 40,
    borderTopWidth: 1,
    borderTopColor: palette.line,
    paddingTop: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  footerText: { fontSize: 8, color: palette.muted },
  transcriptLine: {
    fontSize: 8.5,
    lineHeight: 1.4,
    color: '#3d4c67',
    marginBottom: 4,
  },
});

function scoreTone(score) {
  if (score >= 75) return palette.success;
  if (score >= 50) return palette.warning;
  return palette.danger;
}

function pillStyle(recommendation) {
  if (recommendation === 'strong_hire' || recommendation === 'hire') {
    return { backgroundColor: '#e7f7ef', color: '#0b6f4e' };
  }
  if (recommendation === 'lean_hire') return { backgroundColor: '#fff6e8', color: '#9a6700' };
  if (recommendation === 'no_hire') return { backgroundColor: '#fcecf0', color: '#9b2948' };
  return { backgroundColor: '#eef1f7', color: '#5d6b80' };
}

function BulletList({ items, dot = palette.blue }) {
  if (!items?.length) {
    return <Text style={{ fontSize: 9, color: palette.muted }}>—</Text>;
  }
  return <View>
    {items.map(item => <View key={item} style={styles.bulletItem}>
      <View style={[styles.bulletDot, { backgroundColor: dot }]} />
      <Text style={styles.bulletText}>{item}</Text>
    </View>)}
  </View>;
}

function ScoreBar({ label, score, status }) {
  const safe = Math.min(RUBRIC_SCORE_MAX, Math.max(0, Math.round(score)));
  const fill = Math.round((safe / RUBRIC_SCORE_MAX) * 100);
  return <View style={styles.scoreRow}>
    <View style={styles.scoreHead}>
      <Text style={styles.scoreName}>{label}</Text>
      <Text style={styles.scoreStatus}>{String(status ?? '').replaceAll('_', ' ')} · {safe}/{RUBRIC_SCORE_MAX}</Text>
    </View>
    <View style={styles.scoreTrack}>
      <View style={[styles.scoreFill, { width: `${fill}%`, backgroundColor: scoreTone(fill) }]} />
    </View>
  </View>;
}

function CoverageBlock({ title, items }) {
  return <View>
    <Text style={styles.coverageTitle}>{title}</Text>
    <BulletList items={items} />
  </View>;
}

export function InterviewReportDocument({ session, report, generatedLabel }) {
  const generatedAt = generatedLabel ?? (report.generatedAt
    ? new Date(report.generatedAt).toLocaleString()
    : new Date().toLocaleString());
  const evidenceRows = report.rubricAssessment.filter(row => row.notes || row.evidence);

  return <Document
    title={`HireLens Report — ${session.name}`}
    author="HireLens"
    subject="Interview Candidate Evaluation"
  >
    <Page size="A4" style={styles.page}>
      <View style={styles.header}>
        <Text style={styles.brand}>Hire<Text style={styles.brandAccent}>Lens</Text></Text>
        <Text style={styles.tagline}>Candidate evaluation report · AI-assisted</Text>
      </View>

      <View style={styles.heroRow}>
        <View style={styles.heroCopy}>
          <Text style={styles.eyebrow}>Candidate evaluation</Text>
          <Text style={styles.candidateName}>{session.name}</Text>
          <Text style={styles.meta}>{session.role} · {clock(session.elapsed)}{'\n'}{session.question}</Text>
          <View style={styles.summaryBox}>
            <Text style={styles.summaryText}>{report.summary}</Text>
          </View>
          <Text style={[styles.pill, pillStyle(report.recommendation)]}>
            {recommendationLabels[report.recommendation] ?? report.recommendation}
          </Text>
        </View>
        <View style={styles.scoreCircle}>
          <Text style={styles.scoreValue}>{report.overallScore}</Text>
          <Text style={styles.scoreLabel}>Overall</Text>
        </View>
      </View>

      <View style={styles.twoCol}>
        <View style={styles.col}>
          <Text style={styles.sectionTitle}>Rubric scores</Text>
          <View style={styles.panel}>
            {report.rubricAssessment.map(row => <ScoreBar
              key={row.criterionId}
              label={`${row.group} · ${row.label}`}
              score={row.score}
              status={row.status}
            />)}
          </View>
        </View>
        <View style={styles.col}>
          <Text style={styles.sectionTitle}>Question coverage</Text>
          <View style={styles.panel}>
            <CoverageBlock title="Asked and answered" items={report.coverage.askedAndAnswered} />
            <CoverageBlock title="Asked but still missing" items={report.coverage.askedButMissing} />
            <CoverageBlock title="Strong without being asked" items={report.coverage.addressedWithoutPrompt} />
            <CoverageBlock title="Gaps to probe" items={report.coverage.gaps} />
          </View>
        </View>
      </View>

      <View style={styles.twoCol}>
        <View style={styles.col}>
          <Text style={styles.sectionTitle}>Strengths</Text>
          <View style={styles.panel}><BulletList items={report.strengths} dot={palette.success} /></View>
        </View>
        <View style={styles.col}>
          <Text style={styles.sectionTitle}>Concerns</Text>
          <View style={styles.panel}><BulletList items={report.concerns} dot={palette.danger} /></View>
        </View>
      </View>

      <Text style={styles.sectionTitle}>Evidence & highlights</Text>
      {evidenceRows.map(row => <View key={row.criterionId} style={styles.evidenceItem}>
        <View style={styles.evidenceHead}>
          <Text style={styles.evidenceLabel}>{row.label}</Text>
          <Text style={styles.evidenceMeta}>{String(row.status).replaceAll('_', ' ')} · {row.score}/{RUBRIC_SCORE_MAX}</Text>
        </View>
        {row.evidence ? <Text style={styles.quote}>“{row.evidence}”</Text> : null}
        {row.notes ? <Text style={styles.note}>{row.notes}</Text> : null}
      </View>)}
      {report.highlights.map((item, index) => <View
        key={`${item.quote}-${index}`}
        style={[styles.highlight, item.type === 'flag' ? styles.highlightFlag : styles.highlightStrong]}
      >
        <Text style={[styles.highlightType, item.type === 'flag' && { color: '#ac354f' }]}>
          {highlightLabels[item.type]}
        </Text>
        <Text style={styles.quote}>“{item.quote}”</Text>
        <Text style={styles.note}>{item.insight}</Text>
      </View>)}

      <Text style={styles.sectionTitle}>Suggested next steps</Text>
      <View style={styles.panel}><BulletList items={report.nextSteps} /></View>

      <View style={styles.footer} fixed>
        <Text style={styles.footerText}>Generated {generatedAt}</Text>
        <Text style={styles.footerText}>HireLens · Confidential interview evaluation</Text>
      </View>
    </Page>

    {session.entries.length > 0 && <Page size="A4" style={styles.page}>
      <Text style={styles.sectionTitle}>Transcript</Text>
      <View style={styles.panel}>
        {session.entries.map(entry => <Text key={entry.id} style={styles.transcriptLine}>
          {clock(entry.time)} · {speakers[entry.source]}: {entry.text}
        </Text>)}
      </View>
      <View style={styles.footer} fixed>
        <Text style={styles.footerText}>{session.name} · {session.role}</Text>
        <Text style={styles.footerText}>Page 2</Text>
      </View>
    </Page>}
  </Document>;
}