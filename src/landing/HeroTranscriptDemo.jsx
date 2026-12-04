import React, { useEffect, useState } from 'react';

const LINES = [
  { speaker: 'Candidate', source: 'mic', time: '00:18', text: 'I’d start with bounded queues and shed load at the edge before the database.' },
  { speaker: 'You', source: 'tab', time: '00:22', text: 'Walk me through how you’d measure whether that actually fixed p95 latency.' },
  { speaker: 'Candidate', source: 'mic', time: '00:26', text: 'Histograms per service, then compare canary against baseline for twenty-four hours.' },
  { speaker: 'You', source: 'tab', time: '00:31', text: 'What trade-off would you accept if error rate ticked up slightly?' },
];

const SUMMARY = {
  decisions: ['Proceed to system design round', 'Follow up on observability story'],
  actions: ['Send take-home on rate limiting'],
};

export function HeroTranscriptDemo() {
  const [visibleCount, setVisibleCount] = useState(0);
  const [showSummary, setShowSummary] = useState(false);
  const [pulse, setPulse] = useState(true);

  useEffect(() => {
    let cancelled = false;
    let lineTimer;
    let summaryTimer;
    let resetTimer;

    const cycle = () => {
      if (cancelled) return;
      setVisibleCount(0);
      setShowSummary(false);
      setPulse(true);

      let i = 0;
      const tick = () => {
        if (cancelled) return;
        i += 1;
        setVisibleCount(i);
        if (i < LINES.length) lineTimer = window.setTimeout(tick, 1400);
        else {
          setPulse(false);
          summaryTimer = window.setTimeout(() => {
            if (!cancelled) setShowSummary(true);
          }, 500);
          resetTimer = window.setTimeout(cycle, 5200);
        }
      };
      lineTimer = window.setTimeout(tick, 800);
    };

    cycle();
    return () => {
      cancelled = true;
      window.clearTimeout(lineTimer);
      window.clearTimeout(summaryTimer);
      window.clearTimeout(resetTimer);
    };
  }, []);

  return (
    <div className="hero-demo" aria-hidden="true">
      <div className="hero-demo-chrome">
        <span className={`hero-demo-live ${pulse ? 'on' : ''}`}>Live transcript</span>
        <span className="hero-demo-lag">&lt; 2s lag</span>
      </div>
      <div className="hero-demo-body">
        {LINES.slice(0, visibleCount).map((line, index) => (
          <div key={`${line.time}-${index}`} className="hero-demo-line" style={{ animationDelay: `${index * 40}ms` }}>
            <span className={`hero-demo-avatar ${line.source}`}>{line.source === 'mic' ? 'C' : 'Y'}</span>
            <div className="hero-demo-text">
              <div className="hero-demo-meta">
                <strong>{line.speaker}</strong>
                <time>{line.time}</time>
              </div>
              <p>{line.text}</p>
            </div>
          </div>
        ))}
        {visibleCount === 0 && (
          <p className="hero-demo-placeholder">Waiting for audio…</p>
        )}
      </div>
      <div className={`hero-demo-summary ${showSummary ? 'visible' : ''}`}>
        <strong>When you stop recording</strong>
        <ul>
          <li><span>Decisions</span>{SUMMARY.decisions[0]}</li>
          <li><span>Action</span>{SUMMARY.actions[0]}</li>
        </ul>
      </div>
    </div>
  );
}