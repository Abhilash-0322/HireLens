import React from 'react';

export function ScoreRing({ score, label = 'Overall' }) {
  const safe = Math.min(100, Math.max(0, Math.round(score)));
  const tone = safe >= 80 ? 'excellent' : safe >= 65 ? 'good' : safe >= 45 ? 'fair' : 'low';
  return <div className={`score-ring ${tone}`} aria-label={`${label}: ${safe} out of 100`}>
    <svg viewBox="0 0 120 120" role="img" aria-hidden="true">
      <circle className="score-ring-track" cx="60" cy="60" r="48" />
      <circle className="score-ring-value" cx="60" cy="60" r="48" style={{ '--score': safe }} />
    </svg>
    <div className="score-ring-inner">
      <strong>{safe}</strong>
      <small>{label}</small>
    </div>
  </div>;
}