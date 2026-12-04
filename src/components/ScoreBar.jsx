import React from 'react';
import { RUBRIC_SCORE_MAX } from '../lib/report.js';

export function ScoreBar({ label, score, status, maxScore = RUBRIC_SCORE_MAX }) {
  const safe = Math.min(maxScore, Math.max(0, Math.round(score)));
  const fill = Math.round((safe / maxScore) * 100);
  const tone = status === 'not_observed' ? 'muted' : fill >= 75 ? 'good' : fill >= 50 ? 'fair' : 'low';
  return <div className="score-bar">
    <div className="score-bar-heading">
      <span>{label}</span>
      <strong>{status ? `${status.replaceAll('_', ' ')} · ${safe}/${maxScore}` : `${safe}/${maxScore}`}</strong>
    </div>
    <div className={`score-bar-meter ${tone}`} role="progressbar" style={{ '--value': fill }} aria-valuenow={safe} aria-valuemin={0} aria-valuemax={maxScore} aria-label={label} />
  </div>;
}