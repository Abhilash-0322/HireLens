import React, { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  AudioLines, Bookmark, Check, ChevronDown, CircleHelp, Clock3, Code2, Copy,
  Download, Flag, History, LayoutGrid, ListChecks, Mic, Monitor, Network, Plus, Radio,
  Sparkles, Square, X, MessagesSquare, LogOut, Send, UserRound,
} from 'lucide-react';
import { openAudioSource } from './audio.js';
import { clock, highlightLabels, isCovered, reportText, rubric, sample, speakers } from './interview.js';
import './styles.css';

const groups = [
  { name: 'System design', icon: Network, color: 'blue' },
  { name: 'Data structures & algorithms', icon: Code2, color: 'violet' },
  { name: 'Communication', icon: MessagesSquare, color: 'green' },
];
const inputs = [
  { id: 'mic', title: 'Microphone', role: 'Interviewer', icon: Mic },
  { id: 'tab', title: 'Browser tab', role: 'Candidate', icon: Monitor },
];
const wave = [11, 22, 15, 30, 45, 27, 34, 55, 41, 64, 35, 48, 70, 52, 31, 59, 43, 66, 47, 72, 49, 59, 33, 52, 42, 64, 58, 31, 53, 38, 44, 24, 36, 23, 15, 8];
function readableAnswer(text) {
  const unmatched = text.lastIndexOf('[[');
  const closes = unmatched < 0 ? -1 : text.indexOf(']]', unmatched);
  const complete = closes >= 0 ? text : unmatched >= 0 ? text.slice(0, unmatched) : text;
  return complete.replace(/\s*\[\[[^\]]+\]\]/g, '').trimStart();
}

function App() {
  const [session, setSession] = useState(sample);
  const [history, setHistory] = useState([]);
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authMode, setAuthMode] = useState('login');
  const [authError, setAuthError] = useState('');
  const [view, setView] = useState('workspace');
  const [sources, setSources] = useState({});
  const [drafts, setDrafts] = useState({});
  const [tab, setTab] = useState('transcript');
  const [selected, setSelected] = useState('');
  const [quote, setQuote] = useState('');
  const [dialog, setDialog] = useState('');
  const [configured, setConfigured] = useState(null);
  const [notice, setNotice] = useState('');
  const [audioError, setAudioError] = useState('');
  const [analysis, setAnalysis] = useState({ pending: false, error: '', retry: 0 });
  const [askInterviewId, setAskInterviewId] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState([]);
  const [chatStreaming, setChatStreaming] = useState(false);
  const connections = useRef({});
  const saveQueue = useRef(Promise.resolve());
  const currentId = useRef(sample.id);
  const startAt = useRef(0);
  const toastTimer = useRef();
  const transcript = useRef();
  const chatEnd = useRef();
  const chatAbort = useRef();

  const active = session.status === 'active';
  const stopping = session.status === 'stopping';
  const ended = session.status === 'done';
  const selectedEntry = session.entries.find(entry => entry.id === selected);
  const covered = rubric.filter(item => isCovered(session, item.id)).length;
  const lastCandidate = session.entries.findLast(entry => entry.source === 'tab')?.id;

  useEffect(() => { chatEnd.current?.scrollIntoView({ block: 'end' }); }, [chatMessages]);

  useEffect(() => {
    Promise.all([fetch('/api/status'), fetch('/api/auth/me')]).then(async ([status, me]) => {
      const info = await status.json();
      setConfigured(info.configured);
      if (me.ok) {
        const data = await me.json();
        setUser(data.user);
        const saved = await fetch('/api/interviews');
        if (saved.ok) setHistory((await saved.json()).interviews);
      }
    }).catch(() => setConfigured(false)).finally(() => setAuthLoading(false));
    return () => Object.values(connections.current).forEach(connection => connection.stop());
  }, []);

  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startAt.current) / 1000);
      setSession(previous => ({ ...previous, elapsed }));
    }, 1000);
    return () => clearInterval(timer);
  }, [active]);

  useEffect(() => {
    if (!ended || session.demo) return;
    saveInterview(session);
  }, [ended, session]);

  useEffect(() => {
    if (!user || session.demo || (!active && !stopping && !ended) || !session.entries.length) return;
    const timer = setTimeout(() => { void saveInterview(session); }, 1200);
    return () => clearTimeout(timer);
  }, [session.id, session.entries, session.pins, session.evidence, session.overrides, session.followup, user, active, stopping, ended]);

  function saveInterview(interview) {
    if (!user || !interview.question) return;
    saveQueue.current = saveQueue.current.catch(() => {}).then(async () => {
      const response = await fetch(`/api/interviews/${encodeURIComponent(interview.id)}`, {
        method: 'PUT', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ interviewId: interview.id, name: interview.name, role: interview.role,
          question: interview.question, elapsed: interview.elapsed, entries: interview.entries,
          pins: interview.pins, evidence: interview.evidence, overrides: interview.overrides, followup: interview.followup }),
      }).catch(() => null);
      if (!response?.ok) return;
      const { interview: saved } = await response.json();
      setHistory(previous => [saved, ...previous.filter(item => item.id !== saved.id)].slice(0, 50));
    });
    return saveQueue.current;
  }

  async function submitAuth(event) {
    event.preventDefault();
    setAuthError('');
    const form = new FormData(event.currentTarget);
    const payload = Object.fromEntries(form);
    try {
      const response = await fetch(`/api/auth/${authMode === 'register' ? 'register' : 'login'}`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload),
      });
      const body = await response.text();
      let result;
      try { result = JSON.parse(body); }
      catch { throw new Error('The HireLens server needs a restart. Stop it and run npm run dev again.'); }
      if (!response.ok) throw new Error(result.error || 'Could not sign in.');
      setUser(result.user);
      const saved = await fetch('/api/interviews');
      if (saved.ok) setHistory((await saved.json()).interviews);
    } catch (error) { setAuthError(error.message); }
  }

  async function signOut() {
    chatAbort.current?.abort();
    if (active || stopping) endInterview();
    await fetch('/api/auth/logout', { method: 'POST' });
    setUser(null);
    setHistory([]);
    setAskInterviewId('');
    setChatMessages([]);
    setSession(sample);
    setView('workspace');
  }

  function updateChatMessage(id, update) {
    setChatMessages(messages => messages.map(message => message.id === id ? { ...message, ...update } : message));
  }

  async function sendInterviewQuestion(event, suggestedQuestion) {
    event?.preventDefault();
    const question = (suggestedQuestion ?? chatInput).trim();
    if (!askInterviewId || !question || chatStreaming) return;
    const previousHistory = chatMessages.filter(message => ['user', 'assistant'].includes(message.role) && message.text.trim())
      .slice(-10).map(message => ({ role: message.role === 'assistant' ? 'model' : 'user', text: message.text }));
    const userMessage = { id: `user-${Date.now()}`, role: 'user', text: question };
    const answerId = `answer-${Date.now()}`;
    setChatMessages(messages => [...messages, userMessage, { id: answerId, role: 'assistant', question, text: '', citations: [], streaming: true }]);
    setChatInput('');
    const controller = new AbortController();
    chatAbort.current = controller;
    setChatStreaming(true);
    let streamedText = '';
    try {
      const response = await fetch(`/api/interviews/${encodeURIComponent(askInterviewId)}/ask`, {
        method: 'POST', signal: controller.signal, headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ question, history: previousHistory }),
      });
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.error || 'Could not ask about this interview.');
      }
      if (!response.body) throw new Error('Streaming is unavailable in this browser.');
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let completed = false;
      const handleEvent = event => {
        if (event.type === 'delta') {
          streamedText += event.text;
          updateChatMessage(answerId, { text: readableAnswer(streamedText), streaming: true });
        } else if (event.type === 'done') {
          completed = true;
          updateChatMessage(answerId, { text: event.answer, citations: event.citations ?? [], streaming: false });
        } else if (event.type === 'error') {
          throw new Error(event.error || 'Gemini could not finish this answer.');
        }
      };
      while (true) {
        const { value, done } = await reader.read();
        buffer += decoder.decode(value, { stream: !done });
        let newline;
        while ((newline = buffer.indexOf('\n')) >= 0) {
          const line = buffer.slice(0, newline).trim();
          buffer = buffer.slice(newline + 1);
          if (line) handleEvent(JSON.parse(line));
        }
        if (done) break;
      }
      if (buffer.trim()) handleEvent(JSON.parse(buffer));
      if (!completed) throw new Error('The answer stream ended before Gemini finished.');
    } catch (error) {
      if (error.name === 'AbortError') updateChatMessage(answerId, { text: readableAnswer(streamedText), streaming: false, stopped: true });
      else updateChatMessage(answerId, { text: readableAnswer(streamedText), streaming: false, error: error.message });
    } finally {
      if (chatAbort.current === controller) chatAbort.current = null;
      setChatStreaming(false);
    }
  }

  function openAnswerCitation(citation) {
    const interview = history.find(item => item.id === citation.interviewId);
    if (!interview) return;
    loadSession(interview);
    setSelected(citation.id.slice(interview.id.length + 1));
    setTimeout(() => document.getElementById(`entry-${citation.id.slice(interview.id.length + 1)}`)?.scrollIntoView({ block: 'center' }), 30);
  }

  useEffect(() => {
    if (!lastCandidate || session.demo || (!active && !stopping && !ended)) return;
    if (session.analyzed === lastCandidate && !analysis.retry) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setAnalysis(value => ({ ...value, pending: true, error: '' }));
      try {
        const response = await fetch('/api/analyze', {
          method: 'POST', signal: controller.signal, headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ question: session.question, entries: session.entries.slice(-28) }),
        });
        const data = await response.json();
        if (controller.signal.aborted) return;
        if (!response.ok) throw new Error(data.error || 'Analysis is unavailable.');
        setSession(previous => previous.id === session.id ? {
          ...previous, evidence: { ...previous.evidence, ...data.evidence }, followup: data.followup, analyzed: lastCandidate,
        } : previous);
        setAnalysis({ pending: false, error: '', retry: 0 });
      } catch (error) {
        if (controller.signal.aborted) return;
        setAnalysis(value => ({ ...value, pending: false, error: error.message }));
      }
    }, 1100);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [session.id, lastCandidate, analysis.retry]);

  useEffect(() => {
    if (active && tab === 'transcript' && transcript.current && !selected) {
      transcript.current.scrollTop = transcript.current.scrollHeight;
    }
  }, [session.entries.length, drafts, active, tab, selected]);

  function announce(message) {
    clearTimeout(toastTimer.current);
    setNotice(message);
    toastTimer.current = setTimeout(() => setNotice(''), 2600);
  }

  async function connectSource(source, interviewId = session.id) {
    if (connections.current[source]) return;
    setAudioError('');
    setSources(previous => ({ ...previous, [source]: 'connecting' }));
    try {
      const connection = await openAudioSource(source, (type, text) => {
        if (currentId.current !== interviewId) return;
        const finalTime = Math.max(0, Math.floor((Date.now() - startAt.current) / 1000));
        if (type === 'ready') setSources(previous => ({ ...previous, [source]: 'connected' }));
        if (type === 'interim') setDrafts(previous => ({ ...previous, [source]: text }));
        if (type === 'final') {
          setDrafts(previous => ({ ...previous, [source]: '' }));
          const entry = { id: crypto.randomUUID(), source, text: text.trim(), time: finalTime };
          if (entry.text) setSession(previous => previous.id === interviewId
            ? { ...previous, entries: [...previous.entries, entry] } : previous);
        }
        if (type === 'error' || (type === 'closed' && text)) setAudioError(text);
        if (type === 'closed') {
          delete connections.current[source];
          setSources(previous => ({ ...previous, [source]: '' }));
          setDrafts(previous => ({ ...previous, [source]: '' }));
        }
      });
      if (currentId.current !== interviewId) connection.stop();
      else connections.current[source] = connection;
    } catch (error) {
      if (currentId.current !== interviewId) return;
      setAudioError(error.message);
      setSources(previous => ({ ...previous, [source]: '' }));
    }
  }

  function loadSession(next) {
    currentId.current = next.id;
    setSession({ ...next, status: next.status ?? 'done' });
    setSelected('');
    setQuote('');
    setTab('transcript');
    setAudioError('');
    setView('workspace');
    setAnalysis({ pending: false, error: '', retry: 0 });
  }

  function startInterview(event) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const next = {
      id: crypto.randomUUID(), status: 'active', name: fields.get('name').trim() || 'Candidate',
      role: fields.get('role').trim() || 'Technical interview', question: fields.get('question').trim(),
      elapsed: 0, entries: [], pins: [], evidence: {}, overrides: {}, followup: null,
    };
    startAt.current = Date.now();
    loadSession(next);
    setDialog('');
    void connectSource('mic', next.id);
  }

  function endInterview() {
    const elapsed = Math.floor((Date.now() - startAt.current) / 1000);
    setSession(previous => ({ ...previous, status: 'stopping', elapsed }));
    Object.values(connections.current).forEach(connection => connection.stop());
    setTimeout(() => {
      connections.current = {};
      setDrafts({});
      setSources({});
      setSession(previous => previous.status === 'stopping' ? { ...previous, status: 'done' } : previous);
      announce('Scorecard saved in this browser');
    }, 3400);
  }

  function selectEntry(entry, text = '') {
    setSelected(entry.id);
    setQuote(text);
  }

  function jumpTo(entryId) {
    setTab('transcript');
    setSelected(entryId);
    setQuote('');
    setTimeout(() => document.getElementById(`entry-${entryId}`)?.scrollIntoView({ block: 'nearest' }), 20);
  }

  function pin(type) {
    const entry = selectedEntry ?? session.entries.findLast(item => item.source === 'tab') ?? session.entries.at(-1);
    if (!entry) return;
    const exact = quote && entry.text.includes(quote) ? quote : entry.text;
    const mark = { id: crypto.randomUUID(), type, entryId: entry.id, time: entry.time, quote: exact };
    setSession(previous => ({ ...previous, pins: [...previous.pins, mark] }));
    announce(`${highlightLabels[type]} pinned`);
    window.getSelection()?.removeAllRanges();
    setQuote('');
  }

  function toggleRubric(id) {
    setSession(previous => ({
      ...previous,
      overrides: { ...previous.overrides, [id]: !isCovered(previous, id) },
    }));
  }

  function exportReport() {
    const url = URL.createObjectURL(new Blob([reportText(session)], { type: 'text/markdown' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `hirelens-${session.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'scorecard'}.md`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    announce('Scorecard exported');
  }

  async function copyQuestion() {
    try {
      await navigator.clipboard.writeText(session.followup.question);
      announce('Question copied');
    } catch { announce('Select the question to copy it'); }
  }

  function openNew() {
    if (active || stopping) { setView('workspace'); return; }
    setDialog('new');
  }

  if (authLoading) return <div className="auth-screen"><div className="auth-card"><span className="brand-icon"><AudioLines size={22} /></span><p>Connecting to your interview workspace…</p></div></div>;

  if (!user) return <div className="auth-screen"><section className="auth-card">
    <div className="auth-brand"><span className="brand-icon"><AudioLines size={22} /></span><span>Hire<span className="brand-accent">Lens</span></span></div>
    <p className="auth-eyebrow">PRIVATE INTERVIEW WORKSPACE</p>
    <h1>{authMode === 'login' ? 'Welcome back' : 'Create your account'}</h1>
    <p className="auth-subtitle">{authMode === 'login' ? 'Sign in to access your interview scorecards.' : 'Your transcripts and scorecards are saved to your account.'}</p>
    <form onSubmit={submitAuth}>
      {authMode === 'register' && <label>Your name<input name="name" autoComplete="name" maxLength="80" required autoFocus /></label>}
      <label>Email address<input name="email" type="email" autoComplete="email" maxLength="254" required autoFocus={authMode === 'login'} /></label>
      <label>Password<input name="password" type="password" autoComplete={authMode === 'login' ? 'current-password' : 'new-password'} minLength="10" maxLength="256" required /></label>
      {authError && <p className="error-note" role="alert">{authError}</p>}
      <button className="button primary auth-submit">{authMode === 'login' ? 'Sign in' : 'Create account'}</button>
    </form>
    <button className="auth-switch" onClick={() => { setAuthMode(authMode === 'login' ? 'register' : 'login'); setAuthError(''); }}>
      {authMode === 'login' ? 'New to HireLens? Create an account' : 'Already have an account? Sign in'}
    </button>
  </section><p className="auth-storage"><span /> MongoDB storage enabled</p></div>;

  return <div className="app-shell">
    <aside className="sidebar">
      <button className="brand" onClick={() => setView('workspace')} aria-label="HireLens workspace">
        <span className="brand-icon"><AudioLines size={22} strokeWidth={2.5} /></span>
        <span>Hire<span className="brand-accent">Lens</span></span>
      </button>
      <div className="workspace-label">WORKSPACE</div>
      <nav aria-label="Workspace">
        <button className={view === 'workspace' ? 'nav-item current' : 'nav-item'} onClick={() => setView('workspace')}><LayoutGrid size={17} /> Interview room</button>
        <button className={view === 'history' ? 'nav-item current' : 'nav-item'} onClick={() => setView('history')}><History size={17} /> Past interviews</button>
        <button className={view === 'ask' ? 'nav-item current' : 'nav-item'} onClick={() => setView('ask')}><Sparkles size={17} /> Ask AI</button>
      </nav>
      <div className="sidebar-bottom">
        <button className="nav-item" onClick={() => setDialog('help')}><CircleHelp size={17} /> Capture guide</button>
        <div className="workspace-profile"><span className="profile-avatar">{initials(user.name)}</span><span className="account-name"><strong>{user.name}</strong><small>{user.email}</small></span><button className="icon-button logout-button" onClick={signOut} aria-label="Sign out" title="Sign out"><X size={15} /></button></div>
      </div>
    </aside>

    <main className="main">
      <header className="topbar">
        <div className="breadcrumb"><span>Workspace</span><span className="separator">/</span><strong>{view === 'workspace' ? 'Interview room' : view === 'history' ? 'Past interviews' : 'Ask AI'}</strong></div>
        <div className="topbar-actions"><button className="button secondary topbar-signout" onClick={signOut}><LogOut size={16} /> Sign out</button><button className="button primary new-button" onClick={openNew} disabled={active || stopping}><Plus size={17} /> New interview</button></div>
      </header>
      {view === 'ask' ? <div className="page ask-page">
        <div className="page-title"><div><h1>Interview Q&amp;A</h1><p>Ask follow-ups about one candidate, grounded in their full transcript.</p></div></div>
        <section className="qa-context card" aria-label="Interview context">
          <label><span>Interview</span><select aria-label="Interview" value={askInterviewId} onChange={event => {
            chatAbort.current?.abort();
            setAskInterviewId(event.target.value);
            setChatMessages([]);
          }}>
            <option value="">Choose a saved interview</option>
            {history.map(item => <option key={item.id} value={item.id}>{item.name} · {item.role}</option>)}
          </select></label>
          {history.find(item => item.id === askInterviewId) ? <div className="qa-context-details">
            <span className="id-avatar">{initials(history.find(item => item.id === askInterviewId).name)}</span>
            <span><strong>{history.find(item => item.id === askInterviewId).name}</strong><small>{history.find(item => item.id === askInterviewId).role}</small></span>
            <span className="qa-context-stat">{history.find(item => item.id === askInterviewId).entries.length} transcript segments</span>
          </div> : <p className="qa-context-empty">Your questions and answers stay scoped to the interview you select.</p>}
          <button className="button secondary qa-new-chat" disabled={!askInterviewId || chatStreaming || !chatMessages.length} onClick={() => setChatMessages([])}><X size={15} /> New chat</button>
        </section>

        <section className="qa-chat card" aria-label="Interview Q&A chat">
          <div className="qa-chat-heading"><span className="qa-ai-avatar"><Sparkles size={17} /></span><div><strong>HireLens assistant</strong><small>{askInterviewId ? 'Answers are grounded in this interview transcript' : 'Select an interview to start'}</small></div><span className="qa-live-status"><i />{chatStreaming ? 'Responding' : 'Transcript grounded'}</span></div>
          <div className="qa-messages" role="log" aria-live="polite" aria-label="Conversation">
            {!askInterviewId && <div className="qa-empty"><span className="qa-empty-icon"><MessagesSquare size={23} /></span><h2>Choose an interview to get started</h2><p>HireLens will read the full transcript, keep follow-up questions in context, and link answers back to the candidate’s words.</p>{!history.length && <small>There are no saved interviews yet.</small>}</div>}
            {askInterviewId && !chatMessages.length && <div className="qa-empty"><span className="qa-empty-icon"><Sparkles size={23} /></span><h2>What would you like to know?</h2><p>Ask in plain language. Answers stay grounded in the transcript and include clickable sources.</p><div className="qa-suggestions">
              {['What was the candidate’s main approach?', 'Which trade-offs did they discuss?', 'What did they say about failure cases?'].map(prompt => <button key={prompt} disabled={chatStreaming} onClick={() => void sendInterviewQuestion(null, prompt)}>{prompt}<span>→</span></button>)}
            </div></div>}
            {chatMessages.map(message => <article className={`qa-message ${message.role === 'user' ? 'from-user' : 'from-ai'}`} key={message.id}>
              <span className={`qa-message-avatar ${message.role === 'user' ? 'user' : ''}`}>{message.role === 'user' ? <UserRound size={16} /> : <Sparkles size={15} />}</span>
              <div className="qa-message-content"><div className="qa-message-meta">{message.role === 'user' ? 'You' : 'HireLens'}{message.streaming && <span className="qa-generating">Writing answer<span className="typing-dots"><i /><i /><i /></span></span>}{message.stopped && <span className="qa-stopped">Stopped</span>}</div>
                {message.text && <p className={message.streaming ? 'streaming-text' : ''}>{message.text}{message.streaming && <span className="stream-cursor" aria-hidden="true" />}</p>}
                {message.error && <div className="qa-message-error" role="alert">{message.error}<button onClick={() => void sendInterviewQuestion(null, message.question)}>Try again</button></div>}
                {!!message.citations?.length && <div className="qa-citations"><span>Sources from transcript</span>{message.citations.map(citation => <button key={citation.id} onClick={() => openAnswerCitation(citation)}><span className="qa-source-time">{clock(citation.time)}</span><span><strong>“{citation.answer}”</strong><small>Asked: {citation.question}</small></span><span className="qa-source-arrow">↗</span></button>)}</div>}
              </div>
            </article>)}
            <div ref={chatEnd} />
          </div>
          <form className="qa-composer" onSubmit={event => void sendInterviewQuestion(event)}>
            <label className="sr-only" htmlFor="qa-prompt">Ask a question about this interview</label>
            <textarea id="qa-prompt" value={chatInput} maxLength={500} disabled={!askInterviewId || chatStreaming} placeholder={askInterviewId ? 'Ask a question or follow up…' : 'Select an interview first'} onChange={event => setChatInput(event.target.value)} onKeyDown={event => {
              if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); void sendInterviewQuestion(null); }
            }} />
            <div className="qa-composer-footer"><span>AI can miss details. Check important answers against the transcript.</span><div>{chatStreaming ? <button type="button" className="button secondary qa-stop-button" onClick={() => chatAbort.current?.abort()}><Square size={13} /> Stop</button> : <button className="button primary" disabled={!askInterviewId || !chatInput.trim()}><Send size={15} /> Send</button>}</div></div>
          </form>
        </section>
      </div> : view === 'history' ? <div className="page">
        <div className="page-title"><div><h1>Past interviews</h1><p>Ask about candidate answers across your saved interviews.</p></div></div>
        <section className="card history-card" aria-label="Saved interviews">
          {history.length === 0 && <p className="empty-history">Completed interviews will appear here. Save an interview to ask questions about its transcript.</p>}
          {history.map(item => <button className="history-row" key={item.id} onClick={() => {
            if (active || stopping) { announce('End the current interview to open a saved scorecard'); return; }
            loadSession(item);
          }}><span className="id-avatar">{initials(item.name)}</span><span><strong>{item.name}</strong><small>{item.role}</small></span><span className="history-time">{clock(item.elapsed)}</span></button>)}
          <button className="button secondary" onClick={() => {
            if (active || stopping) { announce('End the current interview to open the demo'); return; }
            loadSession({ ...sample });
          }}>Open demo session</button>
        </section>
      </div> :
      <div className="page">
        <div className="page-title">
          <div><h1>Interview room</h1><p>Capture the conversation and collect evidence as you go.</p></div>
          <button className="button secondary export" onClick={exportReport} disabled={!session.entries.length}><Download size={17} /> Export scorecard</button>
        </div>

        <section className="session-banner" aria-label="Interview controls">
          <div className="waveform" aria-hidden="true">{wave.map((height, index) => <i key={index} style={{ '--height': height + 'px', '--delay': (index % 9) * -0.13 + 's' }} className={active && Object.values(sources).includes('connected') ? 'animated' : ''} />)}</div>
          <div className="session-identity">
            <div className="session-kicker"><span className={active ? 'session-pill live' : 'session-pill'}><span />{session.demo ? 'Demo session' : active ? 'Live session' : stopping ? 'Finishing' : 'Completed'}</span></div>
            <h2>{session.name}</h2>
            <p>{session.role}</p>
          </div>
          <div className="session-controls">
            <div className="session-clock"><Clock3 size={16} /><span>{clock(session.elapsed)}</span></div>
            {active || stopping ? <button className="button end-button" onClick={endInterview} disabled={stopping || Object.values(sources).includes('connecting')}><Square size={13} /> {stopping ? 'Finishing…' : 'End interview'}</button>
              : <button className="button live-button" onClick={openNew}><Radio size={17} /> Start live interview</button>}
          </div>
        </section>

        <div className="source-row">
          {inputs.map(({ id, title, role, icon: Icon }) => <button key={id} className="source-card" disabled={!active || Boolean(sources[id])}
            onClick={() => void connectSource(id)}>
            <span className={'source-icon ' + id}><Icon size={19} /></span>
            <span className="source-name"><strong>{title}</strong><small>{role}</small></span>
            <span className={`source-state ${sources[id] === 'connected' ? 'good' : ''}`}><i />{session.demo ? 'Demo input' : sources[id] === 'connected' ? 'Connected' : sources[id] === 'connecting' ? 'Connecting…' : active ? 'Connect' : 'Disconnected'}</span>
          </button>)}
        </div>
        {audioError && <div className="error-note" role="alert">{audioError}</div>}

        <div className="interview-grid">
          <section className="card transcript-card" aria-label="Live transcript">
            <div className="card-heading"><div className="section-icon blue"><AudioLines size={20} /></div><div><h2>Live transcript</h2><p>Speaker-labeled conversation</p></div><span className="count-tag">{session.entries.length} segments</span></div>
            <div className="tabs" role="tablist" aria-label="Transcript views">
              <button role="tab" aria-selected={tab === 'transcript'} onClick={() => setTab('transcript')}>Transcript</button>
              <button role="tab" aria-selected={tab === 'highlights'} onClick={() => setTab('highlights')}>Highlights <span>{session.pins.length}</span></button>
            </div>
            <div className="transcript-body" ref={transcript} role="tabpanel" aria-label={tab === 'transcript' ? 'Transcript' : 'Highlights'}>
              {tab === 'transcript' ? <>
                {session.entries.length === 0 && !Object.values(drafts).some(Boolean) && <div className="empty-state"><AudioLines size={25} /><strong>Waiting for speech</strong><p>Connect your mic and the candidate’s tab. Spoken segments will appear here.</p></div>}
                {session.entries.map(entry => <article key={entry.id} id={`entry-${entry.id}`} className={`entry ${selected === entry.id ? 'selected' : ''}`} tabIndex={0}
                  onClick={() => {
                    const selection = window.getSelection();
                    const fragment = selection?.toString().trim() ?? '';
                    selectEntry(entry, entry.text.includes(fragment) ? fragment : '');
                  }}
                  onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); selectEntry(entry); } }}>
                  <span className={`speaker-icon ${entry.source}`}>{entry.source === 'mic' ? 'I' : initials(session.name)}</span>
                  <div className="utterance"><div className="entry-meta"><strong>{speakers[entry.source]}</strong><time>{clock(entry.time)}</time>{session.pins.some(mark => mark.entryId === entry.id) && <Bookmark size={13} className="bookmark-mark" />}</div><p>{entry.text}</p></div>
                </article>)}
                {Object.entries(drafts).filter(([, text]) => text).map(([source, text]) => <article className="entry draft" key={source}><span className={`speaker-icon ${source}`}>{source === 'mic' ? 'I' : initials(session.name)}</span><div className="utterance"><div className="entry-meta"><strong>{speakers[source]}</strong><time>Transcribing…</time></div><p>{text}</p></div></article>)}
              </> : <>
                {!session.pins.length && <div className="empty-state"><Bookmark size={24} /><strong>No highlights yet</strong><p>Choose a transcript segment and pin it as a Strong Signal or Red Flag.</p></div>}
                {session.pins.map(mark => <article className="pin-entry" key={mark.id}>
                  <div className="pin-meta"><span className={`pin-label ${mark.type}`}>{mark.type === 'strong' ? <Bookmark size={14} /> : <Flag size={14} />}{highlightLabels[mark.type]}</span><time>{clock(mark.time)}</time><button className="icon-button remove" aria-label="Remove highlight" onClick={() => setSession(previous => ({ ...previous, pins: previous.pins.filter(item => item.id !== mark.id) }))}><X size={16} /></button></div>
                  <button className="quote-link" onClick={() => jumpTo(mark.entryId)}>“{mark.quote}”</button>
                </article>)}
              </>}
            </div>
            <div className="transcript-footer">
              <span>{quote ? 'Selected text ready to pin' : selectedEntry ? `Segment selected at ${clock(selectedEntry.time)}` : 'Select a line to pin a quote'}</span>
              <div className="pin-actions"><button className="button strong-button" disabled={!session.entries.length} onClick={() => pin('strong')}><Bookmark size={15} /> Strong Signal</button><button className="button flag-button" disabled={!session.entries.length} onClick={() => pin('flag')}><Flag size={15} /> Red Flag</button></div>
            </div>
          </section>

          <div className="stack">
            <section className="card rubric-card" aria-label="Rubric">
              <div className="card-heading"><div className="section-icon green"><ListChecks size={20} /></div><div><h2>Skill rubric</h2><p>Criteria covered during the interview</p></div></div>
              <div className="coverage"><div><strong>{covered} of {rubric.length} covered</strong><span>{Math.round(covered / rubric.length * 100)}%</span></div><progress value={covered} max={rubric.length} aria-label="Rubric coverage" /></div>
              {groups.map(({ name, icon: Icon, color }) => <details key={name} className="skill" open>
                <summary><span className={`skill-icon ${color}`}><Icon size={16} /></span><strong>{name}</strong><span className="skill-count">{rubric.filter(item => item.group === name && isCovered(session, item.id)).length}/2</span><ChevronDown className="chevron" size={15} /></summary>
                <div className="criteria">{rubric.filter(item => item.group === name).map(item => <div className="criterion" key={item.id}>
                  <label><input type="checkbox" checked={isCovered(session, item.id)} onChange={() => toggleRubric(item.id)} /><span>{item.label}</span></label>
                  {session.evidence[item.id] && <button className="evidence-link" aria-label={`Show evidence for ${item.label}`} onClick={() => jumpTo(session.evidence[item.id])}><Bookmark size={13} /></button>}
                </div>)}</div>
              </details>)}
            </section>
            <section className="card followup-card" aria-label="Follow-up suggestion">
              <div className="card-heading"><div className="section-icon violet"><Sparkles size={19} /></div><div><h2>Suggested follow-up</h2><p>Based on the candidate’s latest answer</p></div></div>
              {analysis.pending && <p className="followup-message" role="status">Reviewing the latest answer…</p>}
              {analysis.error ? <div className="followup-message" role="alert">{analysis.error} <button className="text-button" onClick={() => setAnalysis(previous => ({ pending: false, error: '', retry: previous.retry + 1 }))}>Retry</button></div>
                : session.followup ? <div className="suggestion"><div><strong>{session.followup.question}</strong><button className="icon-button" onClick={copyQuestion} aria-label="Copy follow-up question"><Copy size={16} /></button></div><p>{session.followup.reason}</p></div>
                : !analysis.pending && <p className="followup-message">{lastCandidate ? 'No follow-up suggested for the latest answer.' : 'Suggestions appear after a candidate answer.'}</p>}
            </section>
          </div>
        </div>
      </div>}
    </main>

    {!!dialog && <Modal title={dialog === 'new' ? 'New interview' : 'Capture guide'} onClose={() => setDialog('')}>
      {dialog === 'new' ? <form onSubmit={startInterview}>
        {configured !== true && <p className="error-note">{configured === null ? 'Checking Gemini setup…' : 'Set GEMINI_API_KEY on the local server to start live transcription.'}</p>}
        <label>Candidate name<input name="name" placeholder="e.g. Jordan Lee" maxLength={80} required autoFocus /></label>
        <label>Role<input name="role" placeholder="e.g. Senior Backend Engineer" maxLength={100} required /></label>
        <label>Interview question<textarea name="question" placeholder="e.g. Design a rate limiter for a public API." maxLength={1000} required /></label>
        <p className="form-note">Start with your microphone. Connect the candidate’s browser tab once the interview room opens. Audio is sent to Gemini for transcription. Your scorecard is saved to your account.</p>
        <div className="modal-actions"><button type="button" className="button secondary" onClick={() => setDialog('')}>Cancel</button><button className="button primary" disabled={configured !== true}><Mic size={17} /> Start interview</button></div>
      </form> : <div className="help-content"><p><strong>Microphone</strong> captures the interviewer. Allow microphone access when prompted.</p><p><strong>Browser tab</strong> captures the candidate. In Chrome or Edge, choose the interview tab and enable <strong>Share tab audio</strong>.</p><p>Select a transcript line or drag to select part of a quote, then choose <strong>Strong Signal</strong> or <strong>Red Flag</strong>. End the interview to save the scorecard in this browser.</p></div>}
    </Modal>}
    <div className={`toast ${notice ? 'visible' : ''}`} role="status">{notice && <><Check size={16} /> {notice}</>}</div>
  </div>;
}

function initials(name) {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map(word => word[0]?.toUpperCase()).join('') || 'C';
}

function Modal({ title, children, onClose }) {
  const element = useRef();
  useEffect(() => { element.current.showModal(); }, []);
  return <dialog ref={element} onCancel={onClose} onClick={event => { if (event.target === element.current) onClose(); }}>
    <div className="modal-inner"><div className="modal-heading"><h2>{title}</h2><button className="icon-button" onClick={onClose} aria-label="Close dialog"><X size={20} /></button></div>{children}</div>
  </dialog>;
}

createRoot(document.getElementById('root')).render(<App />);
