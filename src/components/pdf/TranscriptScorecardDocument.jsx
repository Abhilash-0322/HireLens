import React from 'react';
import { Document, Page, Text, View, StyleSheet } from '@react-pdf/renderer';
import { clock, highlightLabels, isCovered, rubric, speakers } from '../../interview.js';

const palette = {
  ink: '#182338',
  muted: '#64728a',
  line: '#e5eaf2',
  blue: '#354ee8',
  hero: '#17264e',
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
  brand: { fontSize: 20, fontFamily: 'Helvetica-Bold', color: palette.white },
  brandAccent: { color: '#93a8ff' },
  tagline: { marginTop: 4, fontSize: 8.5, color: '#b9c6e5' },
  candidateName: { fontSize: 18, fontFamily: 'Helvetica-Bold', marginBottom: 4 },
  meta: { fontSize: 9, color: palette.muted, lineHeight: 1.45, marginBottom: 4 },
  sectionTitle: {
    marginTop: 14,
    marginBottom: 8,
    fontSize: 11,
    fontFamily: 'Helvetica-Bold',
    color: palette.blue,
  },
  panel: {
    backgroundColor: palette.panel,
    borderRadius: 6,
    padding: 10,
    borderWidth: 1,
    borderColor: palette.line,
  },
  row: { flexDirection: 'row', gap: 6, marginBottom: 5 },
  bullet: { width: 10, fontFamily: 'Helvetica-Bold', color: palette.blue },
  line: { flex: 1, lineHeight: 1.45 },
  transcriptLine: { marginBottom: 7, lineHeight: 1.5 },
  time: { fontFamily: 'Helvetica-Bold', color: palette.muted, marginRight: 4 },
  footer: {
    position: 'absolute',
    bottom: 22,
    left: 40,
    right: 40,
    flexDirection: 'row',
    justifyContent: 'space-between',
    fontSize: 8,
    color: palette.muted,
  },
});

export function TranscriptScorecardDocument({ session }) {
  const criteria = session.rubric?.length ? session.rubric : rubric;
  const generatedAt = new Date().toLocaleString();

  return (
    <Document title={`${session.name || 'Interview'} transcript`}>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <Text style={styles.brand}>Hire<Text style={styles.brandAccent}>Lens</Text></Text>
          <Text style={styles.tagline}>Interview transcript & scorecard</Text>
        </View>

        <Text style={styles.candidateName}>{session.name || 'Candidate'}</Text>
        <Text style={styles.meta}>{session.role || 'Technical interview'}</Text>
        <Text style={styles.meta}>Question: {session.question || '—'}</Text>
        <Text style={styles.meta}>Duration: {clock(session.elapsed)}</Text>

        <Text style={styles.sectionTitle}>Rubric</Text>
        <View style={styles.panel}>
          {criteria.map(item => {
            const evidence = session.entries.find(entry => entry.id === session.evidence[item.id]);
            return (
              <View key={item.id} style={styles.row}>
                <Text style={styles.bullet}>{isCovered(session, item.id) ? '✓' : '○'}</Text>
                <Text style={styles.line}>
                  {item.group} · {item.label}
                  {evidence ? ` (${clock(evidence.time)})` : ''}
                </Text>
              </View>
            );
          })}
        </View>

        <Text style={styles.sectionTitle}>Highlights</Text>
        <View style={styles.panel}>
          {session.pins?.length
            ? session.pins.map(pin => (
              <Text key={pin.id} style={styles.line}>
                {clock(pin.time)} · {highlightLabels[pin.type] ?? pin.type} · “{pin.quote}”
              </Text>
            ))
            : <Text style={styles.meta}>No highlights pinned.</Text>}
        </View>

        <Text style={styles.sectionTitle}>Follow-up</Text>
        <View style={styles.panel}>
          <Text style={styles.line}>{session.followup?.question ?? '—'}</Text>
        </View>

        <Text style={styles.sectionTitle}>Transcript</Text>
        {session.entries.map(entry => (
          <Text key={entry.id} style={styles.transcriptLine}>
            <Text style={styles.time}>{clock(entry.time)}</Text>
            {speakers[entry.source]}: {entry.text}
          </Text>
        ))}

        <View style={styles.footer} fixed>
          <Text>Generated {generatedAt}</Text>
          <Text>HireLens · Confidential</Text>
        </View>
      </Page>
    </Document>
  );
}