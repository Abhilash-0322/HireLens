'use client';

import React, { useEffect, useState } from 'react';
import {
  AudioLines,
  ArrowRight,
  Bookmark,
  CheckCircle2,
  Globe,
  ClipboardList,
  Link2,
  MessageSquare,
  Mic,
  MonitorSpeaker,
  Share2,
  Sparkles,
  Timer,
  Users,
  Zap,
} from 'lucide-react';
import { HeroTranscriptDemo } from '../landing/HeroTranscriptDemo.jsx';
import { useInView } from '../hooks/useInView.js';
import '../landing/landing.css';

function Reveal({ children, className = '', delay = 0, as: Tag = 'div' }) {
  const [ref, inView] = useInView();
  return (
    <Tag
      ref={ref}
      className={`reveal ${inView ? 'is-visible' : ''} ${className}`.trim()}
      style={{ '--reveal-delay': `${delay}ms` }}
    >
      {children}
    </Tag>
  );
}

const METRICS = [
  { value: '<2s', label: 'Streaming lag target' },
  { value: '0', label: 'Installs required' },
  { value: '2', label: 'Audio sources (mic + tab)' },
  { value: '1', label: 'Shareable link when done' },
];

const STEPS = [
  {
    title: 'Open a link and press record',
    body: 'Capture your microphone or the audio from a shared browser tab — perfect for back-to-back panels without juggling another desktop app.',
    icon: Mic,
  },
  {
    title: 'Watch the conversation appear',
    body: 'Words stream in with speaker labels and timestamps on every line, so you stay present instead of typing furiously in the margin.',
    icon: Zap,
  },
  {
    title: 'Share notes before the next call',
    body: 'Summaries, decisions, and action items land the moment recording stops. Send a read-only link to hiring managers or your team.',
    icon: Share2,
  },
];

const FEATURES = [
  { icon: Mic, title: 'Microphone capture', text: 'Record in-room or solo debriefs directly from the browser.' },
  { icon: MonitorSpeaker, title: 'Shared tab audio', text: 'Pipe video-call audio from Chrome or Edge with getDisplayMedia — no bot in the meeting.' },
  { icon: Timer, title: 'Labeled transcript', text: 'Speaker attribution and timestamps on every utterance for fast scanning.' },
  { icon: ClipboardList, title: 'Structured wrap-up', text: 'Auto-generated summary, decisions, and action items when the session ends.' },
  { icon: Link2, title: 'Shareable notes', text: 'Read-only links so stakeholders review outcomes without an account.' },
  { icon: Sparkles, title: 'Interview intelligence', text: 'Rubrics, evidence pins, candidate reports, and Ask AI over past conversations.' },
];

const USE_CASES = [
  {
    title: 'Back-to-back hiring panels',
    body: 'You’re the lead with twenty minutes between loops. Hit stop, skim decisions, and forward clean notes before the next candidate walks in.',
  },
  {
    title: 'Remote loop coordination',
    body: 'Capture tab audio from the video call while you annotate live. Everyone sees the same transcript after debrief.',
  },
  {
    title: 'Calibration & audit trail',
    body: 'Pin strong answers and flags to rubric criteria, export scorecards, and revisit what was actually said — not what anyone remembers.',
  },
];

const ROADMAP = [
  { icon: Bookmark, text: 'Highlight a moment live and jump to it later in the transcript.' },
  { icon: MessageSquare, text: 'Ask questions of past interviews — “What did we decide on leveling?”' },
  { icon: Users, text: 'Multi-language transcription and webhook action items to your tracker.' },
];

function goToApp() {
  window.location.href = '/app';
}

export default function LandingPage() {
  const [navSolid, setNavSolid] = useState(false);

  useEffect(() => {
    const onScroll = () => setNavSolid(window.scrollY > 20);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <div className="landing">
      <div className="landing-bg" aria-hidden="true">
        <span className="orb orb-a" />
        <span className="orb orb-b" />
        <span className="orb orb-c" />
      </div>

      <header className={`landing-nav ${navSolid ? 'is-solid' : ''}`}>
        <a className="landing-logo" href="/">
          <span className="brand-icon"><AudioLines size={20} /></span>
          <span>Hire<span className="brand-accent">Lens</span></span>
        </a>
        <nav className="landing-nav-links" aria-label="Primary">
          <a href="#story">Story</a>
          <a href="#how">How it works</a>
          <a href="#features">Features</a>
          <a href="#use-cases">Use cases</a>
        </nav>
        <div className="landing-nav-actions">
          <button type="button" className="button secondary landing-nav-ghost" onClick={goToApp}>
            Sign in
          </button>
          <button type="button" className="button primary" onClick={goToApp}>
            Open workspace
            <ArrowRight size={16} aria-hidden />
          </button>
        </div>
      </header>

      <main>
        <section className="landing-hero">
          <div className="landing-wrap landing-hero-grid">
            <Reveal className="landing-hero-copy">
              <p className="landing-eyebrow">Browser-native interview intelligence</p>
              <h1>
                Record the conversation.
                <span className="landing-gradient-text"> Share the notes.</span>
                <br />
                Before your next call starts.
              </h1>
              <p className="landing-lede">
                HireLens is a browser app that records from your microphone or a shared meeting tab, streams live transcription,
                and produces shareable notes the moment the interview ends. No install — just Chrome or Edge on desktop.
              </p>
              <div className="landing-hero-cta">
                <button type="button" className="button primary landing-cta-main" onClick={goToApp}>
                  Start free in the browser
                  <ArrowRight size={18} aria-hidden />
                </button>
                <a className="button secondary" href="#how">See how it works</a>
              </div>
              <div className="landing-browser-note">
                <Globe size={16} aria-hidden />
                <span>Works on desktop Chrome and Edge</span>
              </div>
            </Reveal>
            <Reveal className="landing-hero-visual" delay={120}>
              <HeroTranscriptDemo />
            </Reveal>
          </div>
          <MetricsStrip />
        </section>

        <section id="story" className="landing-section landing-problem">
          <div className="landing-wrap">
            <Reveal className="landing-section-head">
              <p className="landing-eyebrow">The problem</p>
              <h2>Back-to-back calls shouldn’t mean scrambled notes</h2>
              <p>
                As a team lead jumping from interview to interview, you need more than a doc full of half sentences.
                Context slips, decisions blur, and the panel waits on you to synthesize what everyone heard differently.
              </p>
            </Reveal>
            <div className="problem-grid">
              <Reveal className="problem-card problem-card-dark" delay={0}>
                <h3>Without a live capture layer</h3>
                <ul>
                  <li>Typing splits attention away from the candidate</li>
                  <li>Tab audio and in-room mic never meet in one transcript</li>
                  <li>Debrief starts from memory, not evidence</li>
                </ul>
              </Reveal>
              <Reveal className="problem-card problem-card-light" delay={80}>
                <h3>What changes with HireLens</h3>
                <ul>
                  <li>One link — hit record and stay in the conversation</li>
                  <li>Streaming words with speakers and timestamps</li>
                  <li>Summary, decisions, and actions when you stop</li>
                </ul>
              </Reveal>
            </div>
          </div>
        </section>

        <section id="how" className="landing-section landing-steps-section">
          <div className="landing-wrap">
            <Reveal className="landing-section-head centered">
              <p className="landing-eyebrow">How it works</p>
              <h2>Three steps from “hello” to shareable outcomes</h2>
            </Reveal>
            <ol className="steps-list">
              {STEPS.map((step, index) => {
                const Icon = step.icon;
                return (
                  <Reveal key={step.title} as="li" className="step-card" delay={index * 90}>
                    <span className="step-index">{String(index + 1).padStart(2, '0')}</span>
                    <span className="step-icon"><Icon size={22} aria-hidden /></span>
                    <h3>{step.title}</h3>
                    <p>{step.body}</p>
                  </Reveal>
                );
              })}
            </ol>
          </div>
        </section>

        <section id="features" className="landing-section landing-features-section">
          <div className="landing-wrap">
            <Reveal className="landing-section-head">
              <p className="landing-eyebrow">Built for shipping</p>
              <h2>Everything you need for real interview days</h2>
              <p>From capture to collaboration — aligned with how modern hiring teams actually work.</p>
            </Reveal>
            <div className="features-grid">
              {FEATURES.map((feature, index) => {
                const Icon = feature.icon;
                return (
                  <Reveal key={feature.title} className="feature-card" delay={(index % 3) * 70}>
                    <span className="feature-icon"><Icon size={20} aria-hidden /></span>
                    <h3>{feature.title}</h3>
                    <p>{feature.text}</p>
                  </Reveal>
                );
              })}
            </div>
          </div>
        </section>

        <section id="use-cases" className="landing-section landing-use-cases">
          <div className="landing-wrap">
            <Reveal className="landing-section-head centered">
              <p className="landing-eyebrow">Use cases</p>
              <h2>Where teams reach for HireLens</h2>
            </Reveal>
            <div className="use-case-stack">
              {USE_CASES.map((item, index) => (
                <Reveal key={item.title} className="use-case-row" delay={index * 100}>
                  <span className="use-case-num">{index + 1}</span>
                  <div>
                    <h3>{item.title}</h3>
                    <p>{item.body}</p>
                  </div>
                  <CheckCircle2 size={22} className="use-case-check" aria-hidden />
                </Reveal>
              ))}
            </div>
          </div>
        </section>

        <section className="landing-section landing-roadmap">
          <div className="landing-wrap landing-roadmap-inner">
            <Reveal>
              <p className="landing-eyebrow">On the horizon</p>
              <h2>Going further than notes</h2>
              <p className="landing-roadmap-lede">
                We’re stretching toward live highlights, conversational search over past meetings, multilingual transcription,
                and pushing action items to your workflow tools — without leaving the browser.
              </p>
            </Reveal>
            <ul className="roadmap-list">
              {ROADMAP.map((item, index) => {
                const Icon = item.icon;
                return (
                  <Reveal key={item.text} as="li" delay={index * 80}>
                    <Icon size={18} aria-hidden />
                    <span>{item.text}</span>
                  </Reveal>
                );
              })}
            </ul>
          </div>
        </section>

      </main>

      <footer className="landing-footer">
        <div className="landing-wrap landing-footer-inner">
          <a className="landing-logo" href="/">
            <span className="brand-icon"><AudioLines size={18} /></span>
            <span>Hire<span className="brand-accent">Lens</span></span>
          </a>
          <p>Live transcription and interview intelligence in the browser. No install.</p>
          <button type="button" className="text-button" onClick={goToApp}>Go to app</button>
        </div>
      </footer>
    </div>
  );
}

function MetricsStrip() {
  const [ref, inView] = useInView({ threshold: 0.3 });
  return (
    <div ref={ref} className={`metrics-strip ${inView ? 'is-visible' : ''}`}>
      <div className="landing-wrap metrics-row">
        {METRICS.map((metric) => (
          <div key={metric.label} className="metric-item">
            <strong>{metric.value}</strong>
            <span>{metric.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}