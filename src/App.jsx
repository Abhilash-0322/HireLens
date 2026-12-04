import React, { useEffect, useRef, useState } from 'react';
import {
  AudioLines, Bookmark, Check, ChevronDown, Clock3, Code2, Copy,
  Download, Flag, ListChecks, MapPin, Mic, Monitor, Network, Plus, Radio,
  Sparkles, Square, Loader2, MessagesSquare, LogOut, Send, UserRound, X,
} from 'lucide-react';
import { openAudioSource } from './audio.js';
import {
  clock, createEmptySession, highlightLabels, isCovered, resolveMomentEntryId,
  rubric, sample, sortPinsByTime, speakers, validRubric,
} from './interview.js';
import { reportMarkdown } from './lib/report.js';
import { formatThreadTime, serializeChatMessages } from './lib/chat.js';
import { createAskStreamPainter, readInterviewAskStream } from './lib/ask-stream.js';
import { initials, readableAnswer } from './lib/utils.js';
import { AuthLoading, AuthScreen } from './components/AuthScreen.jsx';
import { CandidateReport } from './components/CandidateReport.jsx';
import { Modal } from './components/Modal.jsx';
import { Sidebar } from './components/Sidebar.jsx';
import { ReportPage } from './views/ReportPage.jsx';
import { ExportReportPdfButton } from './components/ExportReportPdfButton.jsx';
import { ExportTranscriptPdfButton } from './components/ExportTranscriptPdfButton.jsx';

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
const viewTitles = { workspace: 'Interview room', history: 'Past interviews', ask: 'Ask AI', report: 'Candidate report' };

export default function App() {
  const [session, setSession] = useState(createEmptySession);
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
  const [draftRubric, setDraftRubric] = useState(() => rubric.map(item => ({ ...item })));
  const [rubricMode, setRubricMode] = useState('write');
  const [rubricFocus, setRubricFocus] = useState('');
  const [rubricError, setRubricError] = useState('');
  const [rubricBusy, setRubricBusy] = useState(false);
  const [draftRole, setDraftRole] = useState('');
  const [draftInterviewQuestion, setDraftInterviewQuestion] = useState('');
  const [configured, setConfigured] = useState(null);
  const [notice, setNotice] = useState('');
  const [audioError, setAudioError] = useState('');
  const [analysis, setAnalysis] = useState({ pending: false, error: '', retry: 0 });
  const [askInterviewId, setAskInterviewId] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [chatMessages, setChatMessages] = useState([]);
  const [chatStreaming, setChatStreaming] = useState(false);
  const [chatThreads, setChatThreads] = useState([]);
  const [askThreadId, setAskThreadId] = useState('');
  const [chatThreadsLoading, setChatThreadsLoading] = useState(false);
  const [reportInterviewId, setReportInterviewId] = useState('current');
  const [reportState, setReportState] = useState({ pending: false, error: '' });
  const connections = useRef({});
  const saveQueue = useRef(Promise.resolve());
  const currentId = useRef('draft');
  const startAt = useRef(0);
  const toastTimer = useRef();
  const transcript = useRef();
  const chatEnd = useRef();
  const chatAbort = useRef();
  const askThreadIdRef = useRef('');
  const chatMessagesRef = useRef([]);

  const active = session.status === 'active';
  const stopping = session.status === 'stopping';
  const ended = session.status === 'done';
  const selectedEntry = session.entries.find(entry => entry.id === selected);
  const sessionRubric = session.rubric?.length ? session.rubric : rubric;
  const rubricGroups = [...new Set(sessionRubric.map(item => item.group))].map(name => ({
    name, ...(groups.find(group => group.name === name) ?? { icon: ListChecks, color: 'blue' }),
  }));
  const covered = sessionRubric.filter(item => isCovered(session, item.id)).length;
  const lastCandidate = session.entries.findLast(entry => entry.source === 'tab')?.id;
  const canGenerateReport = session.entries.some(entry => entry.source === 'tab');
  const showReportActions = ended || session.demo;

  useEffect(() => { chatEnd.current?.scrollIntoView({ block: 'end' }); }, [chatMessages]);
  useEffect(() => { askThreadIdRef.current = askThreadId; }, [askThreadId]);
  useEffect(() => { chatMessagesRef.current = chatMessages; }, [chatMessages]);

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
    if (!user || session.demo || session.status === 'idle' || !session.question) return;
    if (!active && !stopping && !ended) return;
    if (!session.entries.length && !session.pins.length) return;
    const timer = setTimeout(() => { void saveInterview(session); }, 1200);
    return () => clearTimeout(timer);
  }, [session.id, session.entries, session.pins, session.evidence, session.overrides, session.followup, session.rubric, session.report, session.question, session.status, user, active, stopping, ended]);

  function saveInterview(interview) {
    if (!user || !interview.question) return;
    saveQueue.current = saveQueue.current.catch(() => {}).then(async () => {
      const response = await fetch(`/api/interviews/${encodeURIComponent(interview.id)}`, {
        method: 'PUT', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ interviewId: interview.id, name: interview.name, role: interview.role,
          question: interview.question, rubric: interview.rubric?.length ? interview.rubric : rubric, elapsed: interview.elapsed, entries: interview.entries,
          pins: interview.pins, evidence: interview.evidence, overrides: interview.overrides, followup: interview.followup, report: interview.report ?? null }),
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
    setAskThreadId('');
    setChatThreads([]);
    setChatMessages([]);
    setSession(createEmptySession());
    setView('workspace');
  }

  function updateChatMessage(id, update) {
    setChatMessages(messages => messages.map(message => message.id === id ? { ...message, ...update } : message));
  }

  async function loadChatThreads(interviewId) {
    if (!user || !interviewId) {
      setChatThreads([]);
      return [];
    }
    setChatThreadsLoading(true);
    try {
      const response = await fetch(`/api/interviews/${encodeURIComponent(interviewId)}/chats`);
      if (!response.ok) return [];
      const data = await response.json();
      const threads = data.threads ?? [];
      setChatThreads(threads);
      return threads;
    } finally {
      setChatThreadsLoading(false);
    }
  }

  async function openChatThread(threadId) {
    if (!askInterviewId || !threadId) return;
    chatAbort.current?.abort();
    const response = await fetch(`/api/interviews/${encodeURIComponent(askInterviewId)}/chats/${encodeURIComponent(threadId)}`);
    if (!response.ok) {
      announce('Could not open this chat.');
      return;
    }
    const { thread } = await response.json();
    setAskThreadId(thread.id);
    setChatMessages((thread.messages ?? []).map(message => ({ ...message, citations: message.citations ?? [] })));
  }

  async function ensureChatThread() {
    if (askThreadIdRef.current) return askThreadIdRef.current;
    if (!askInterviewId || !user) return '';
    const response = await fetch(`/api/interviews/${encodeURIComponent(askInterviewId)}/chats`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}',
    });
    if (!response.ok) return '';
    const { thread } = await response.json();
    setAskThreadId(thread.id);
    askThreadIdRef.current = thread.id;
    setChatThreads(previous => [thread, ...previous.filter(item => item.id !== thread.id)]);
    return thread.id;
  }

  async function persistChatThread(threadId, messages) {
    if (!user || !askInterviewId || !threadId) return;
    const response = await fetch(`/api/interviews/${encodeURIComponent(askInterviewId)}/chats/${encodeURIComponent(threadId)}`, {
      method: 'PUT', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ messages: serializeChatMessages(messages) }),
    }).catch(() => null);
    if (!response?.ok) return;
    const { thread } = await response.json();
    setChatThreads(previous => [{ id: thread.id, title: thread.title, updatedAt: thread.updatedAt, preview: thread.preview, messageCount: thread.messageCount }, ...previous.filter(item => item.id !== thread.id)]);
  }

  async function selectAskInterview(interviewId) {
    chatAbort.current?.abort();
    setAskInterviewId(interviewId);
    setAskThreadId('');
    setChatMessages([]);
    if (!interviewId) {
      setChatThreads([]);
      return;
    }
    const threads = await loadChatThreads(interviewId);
    if (threads[0]?.id) await openChatThread(threads[0].id);
  }

  function startNewAskChat() {
    chatAbort.current?.abort();
    setAskThreadId('');
    askThreadIdRef.current = '';
    setChatMessages([]);
  }

  async function deleteChatThread(threadId) {
    if (!askInterviewId || !threadId) return;
    const response = await fetch(`/api/interviews/${encodeURIComponent(askInterviewId)}/chats/${encodeURIComponent(threadId)}`, { method: 'DELETE' });
    if (!response.ok) {
      announce('Could not delete this chat.');
      return;
    }
    setChatThreads(previous => previous.filter(thread => thread.id !== threadId));
    if (askThreadId === threadId) startNewAskChat();
    announce('Chat deleted');
  }

  async function sendInterviewQuestion(event, suggestedQuestion) {
    event?.preventDefault();
    const question = (suggestedQuestion ?? chatInput).trim();
    if (!askInterviewId || !question || chatStreaming) return;
    await ensureChatThread();
    const previousHistory = chatMessages.filter(message => ['user', 'assistant'].includes(message.role) && message.text.trim())
      .slice(-10).map(message => ({ role: message.role === 'assistant' ? 'model' : 'user', text: message.text }));
    const userMessage = { id: `user-${Date.now()}`, role: 'user', text: question };
    const answerId = `answer-${Date.now()}`;
    setChatMessages(messages => [...messages, userMessage, { id: answerId, role: 'assistant', question, text: '', citations: [], streaming: true }]);
    setChatInput('');
    const controller = new AbortController();
    chatAbort.current = controller;
    setChatStreaming(true);
    const painter = createAskStreamPainter(updateChatMessage, answerId);
    let completed = false;
    try {
      const response = await fetch(`/api/interviews/${encodeURIComponent(askInterviewId)}/ask`, {
        method: 'POST', signal: controller.signal, headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ question, history: previousHistory }),
      });
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.error || 'Could not ask about this interview.');
      }
      await readInterviewAskStream(response, event => {
        if (event.type === 'delta') painter.push(event.text);
        else if (event.type === 'done') {
          completed = true;
          painter.cancel();
          updateChatMessage(answerId, { text: event.answer, citations: event.citations ?? [], streaming: false });
        } else if (event.type === 'error') {
          throw new Error(event.error || 'Gemini could not finish this answer.');
        }
      });
      if (!completed) throw new Error('The answer stream ended before Gemini finished.');
    } catch (error) {
      const partial = readableAnswer(painter.finalText(), { streaming: true });
      if (error.name === 'AbortError') updateChatMessage(answerId, { text: partial, streaming: false, stopped: true });
      else updateChatMessage(answerId, { text: partial, streaming: false, error: error.message });
    } finally {
      painter.cancel();
      if (chatAbort.current === controller) chatAbort.current = null;
      setChatStreaming(false);
      const threadId = askThreadIdRef.current;
      setChatMessages(messages => {
        if (threadId && messages.some(message => message.text?.trim() || message.error)) {
          void persistChatThread(threadId, messages);
        }
        return messages;
      });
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
          body: JSON.stringify({ question: session.question, entries: session.entries.slice(-28), rubric: sessionRubric }),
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
  }, [session.id, lastCandidate, session.rubric, analysis.retry]);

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

  async function generateRubricFromAI() {
    if (!draftRole.trim() || !draftInterviewQuestion.trim()) {
      setRubricError('Add the role and interview question first so the rubric can be tailored.');
      return;
    }
    setRubricError('');
    setRubricBusy(true);
    try {
      const response = await fetch('/api/rubric/generate', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ role: draftRole.trim(), question: draftInterviewQuestion.trim(), focus: rubricFocus.trim() }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Could not generate a rubric.');
      if (!validRubric(result.rubric)) throw new Error('The generated rubric needs review. Please generate another draft.');
      setDraftRubric(result.rubric);
      setRubricMode('write');
      announce('AI rubric generated. Review and edit it before starting.');
    } catch (error) {
      setRubricError(error.message || 'Could not generate a rubric.');
    } finally { setRubricBusy(false); }
  }

  function startInterview(event) {
    event.preventDefault();
    if (!validRubric(draftRubric)) {
      setRubricMode('write');
      setRubricError('Add a label for each rubric criterion and remove any empty rows.');
      return;
    }
    const fields = new FormData(event.currentTarget);
    const next = {
      id: crypto.randomUUID(), status: 'active', name: fields.get('name').trim() || 'Candidate',
      role: fields.get('role').trim() || 'Technical interview', question: fields.get('question').trim(),
      rubric: draftRubric.map(item => ({ ...item, group: item.group.trim(), label: item.label.trim() })),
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

  function jumpToMoment(mark) {
    const entryId = resolveMomentEntryId(session, mark);
    if (entryId) jumpTo(entryId);
    else announce('Nothing transcribed at this timestamp yet.');
  }

  function markLiveMoment() {
    if (!active) return;
    const time = Math.max(0, Math.floor((Date.now() - startAt.current) / 1000));
    const entry = selectedEntry
      ?? session.entries.findLast(item => item.time <= time)
      ?? session.entries.at(-1);
    const liveDraft = Object.values(drafts).find(text => text?.trim());
    const excerpt = (quote && entry?.text?.includes(quote) ? quote : entry?.text) || liveDraft?.trim() || '';
    const mark = {
      id: crypto.randomUUID(),
      type: 'moment',
      entryId: entry?.id ?? '',
      time,
      quote: excerpt ? excerpt.slice(0, 280) : `Marked at ${clock(time)}`,
      live: true,
    };
    setSession(previous => ({ ...previous, pins: sortPinsByTime([...previous.pins, mark]) }));
    setTab('highlights');
    announce(`Live moment saved at ${clock(time)}`);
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

  function exportAiReport(interview, report) {
    if (!interview || !report) return;
    const url = URL.createObjectURL(new Blob([reportMarkdown(interview, report)], { type: 'text/markdown' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `hirelens-report-${interview.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'candidate'}.md`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    announce('Report exported');
  }

  function applyGeneratedReport(interviewId, report) {
    setHistory(previous => previous.map(item => item.id === interviewId ? { ...item, report } : item));
    if (session.id === interviewId) setSession(previous => ({ ...previous, report }));
  }

  async function generateReport(interview) {
    if (!interview?.entries?.some(entry => entry.source === 'tab')) {
      setReportState({ pending: false, error: 'Add candidate answers before generating a report.' });
      return;
    }
    setReportState({ pending: true, error: '' });
    try {
      const usePersisted = user && !interview.demo && (history.some(item => item.id === interview.id) || (ended && session.id === interview.id));
      const response = await fetch(usePersisted
        ? `/api/interviews/${encodeURIComponent(interview.id)}/report/generate`
        : '/api/report/generate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: usePersisted ? undefined : JSON.stringify({
          name: interview.name,
          role: interview.role,
          question: interview.question,
          rubric: interview.rubric?.length ? interview.rubric : rubric,
          elapsed: interview.elapsed,
          entries: interview.entries,
          pins: interview.pins,
          evidence: interview.evidence,
          overrides: interview.overrides,
          followup: interview.followup,
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Could not generate a report.');
      applyGeneratedReport(interview.id, data.report);
      if (usePersisted) await saveInterview({ ...interview, report: data.report });
      setReportState({ pending: false, error: '' });
      announce('Candidate report ready');
    } catch (error) {
      setReportState({ pending: false, error: error.message });
    }
  }

  function openReportEntry(entryId) {
    loadSession(reportInterviewId === 'current' ? session : history.find(item => item.id === reportInterviewId) ?? session);
    jumpTo(entryId);
  }

  async function copyQuestion() {
    try {
      await navigator.clipboard.writeText(session.followup.question);
      announce('Question copied');
    } catch { announce('Select the question to copy it'); }
  }

  function openNew() {
    if (active || stopping) { setView('workspace'); return; }
    setDraftRubric(rubric.map(item => ({ ...item })));
    setRubricMode('write');
    setRubricFocus('');
    setRubricError('');
    setDraftRole('');
    setDraftInterviewQuestion('');
    setDialog('new');
  }

  if (authLoading) return <AuthLoading />;

  if (!user) return <AuthScreen
    authMode={authMode}
    authError={authError}
    onSwitchMode={() => { setAuthMode(authMode === 'login' ? 'register' : 'login'); setAuthError(''); }}
    onSubmit={submitAuth}
  />;

  return <div className="app-shell">
    <Sidebar view={view} setView={setView} user={user} onSignOut={signOut} onHelp={() => setDialog('help')} />

    <main className="main">
      <header className="topbar">
        <div className="breadcrumb"><span>Workspace</span><span className="separator">/</span><strong>{viewTitles[view] ?? view}</strong></div>
        <div className="topbar-actions"><button className="button secondary topbar-signout" onClick={signOut}><LogOut size={16} /> Sign out</button><button className="button primary new-button" onClick={openNew} disabled={active || stopping}><Plus size={17} /> New interview</button></div>
      </header>
      {view === 'report' ? <ReportPage
        history={history}
        session={session}
        reportInterviewId={reportInterviewId}
        setReportInterviewId={setReportInterviewId}
        reportState={reportState}
        onGenerate={generateReport}
        onExport={exportAiReport}
        onOpenInterview={loadSession}
        onJumpToEntry={openReportEntry}
        configured={configured}
        onAnnounce={announce}
      /> : view === 'ask' ? <div className="page ask-page">
        <div className="page-title"><div><h1>Interview Q&amp;A</h1><p>Ask follow-ups about one candidate, grounded in their full transcript.</p></div></div>
        <section className="qa-context card" aria-label="Interview context">
          <label><span>Interview</span><select aria-label="Interview" value={askInterviewId} onChange={event => void selectAskInterview(event.target.value)}>
            <option value="">Choose a saved interview</option>
            {history.map(item => <option key={item.id} value={item.id}>{item.name} · {item.role}</option>)}
          </select></label>
          {history.find(item => item.id === askInterviewId) ? <div className="qa-context-details">
            <span className="id-avatar">{initials(history.find(item => item.id === askInterviewId).name)}</span>
            <span><strong>{history.find(item => item.id === askInterviewId).name}</strong><small>{history.find(item => item.id === askInterviewId).role}</small></span>
            <span className="qa-context-stat">{history.find(item => item.id === askInterviewId).entries.length} transcript segments</span>
          </div> : <p className="qa-context-empty">Your questions and answers stay scoped to the interview you select.</p>}
          <button type="button" className="button secondary qa-new-chat" disabled={!askInterviewId || chatStreaming} onClick={startNewAskChat}><Plus size={15} /> New chat</button>
        </section>

        <div className="ask-layout">
          {askInterviewId ? <aside className="qa-thread-panel card" aria-label="Saved Q&A threads">
            <div className="qa-thread-heading">
              <strong>Chat history</strong>
              <small>{chatThreadsLoading ? 'Loading…' : `${chatThreads.length} saved`}</small>
            </div>
            {!chatThreads.length && !chatThreadsLoading && <p className="qa-thread-empty">Your questions about this candidate will save here automatically.</p>}
            <div className="qa-thread-list">
              {chatThreads.map(thread => <div className={`qa-thread-row ${askThreadId === thread.id ? 'current' : ''}`} key={thread.id}>
                <button type="button" className="qa-thread-open" onClick={() => void openChatThread(thread.id)}>
                  <strong>{thread.title || 'Interview Q&A'}</strong>
                  <small>{formatThreadTime(thread.updatedAt)} · {thread.messageCount} messages</small>
                  {thread.preview && <span>{thread.preview}</span>}
                </button>
                <button type="button" className="icon-button qa-thread-delete" aria-label={`Delete chat ${thread.title}`} onClick={() => void deleteChatThread(thread.id)}><X size={14} /></button>
              </div>)}
            </div>
          </aside> : null}

        <section className="qa-chat card" aria-label="Interview Q&A chat">
          <div className="qa-chat-heading"><span className="qa-ai-avatar"><Sparkles size={17} /></span><div><strong>HireLens assistant</strong><small>{askInterviewId
            ? (history.find(item => item.id === askInterviewId)?.report
              ? 'Uses the transcript and saved evaluation report when helpful'
              : 'Grounded in the interview transcript; cites candidate answers')
            : 'Select an interview to start'}</small></div><span className="qa-live-status"><i />{chatStreaming ? 'Responding' : 'Transcript grounded'}</span></div>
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
        </div>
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
          <div className="report-export-toolbar page-title-actions">
            <ExportTranscriptPdfButton
              session={session}
              disabled={!session.entries.length}
              onComplete={() => announce('Transcript PDF downloaded')}
              onError={message => announce(message)}
            />
            {showReportActions && <button type="button" className="button secondary" disabled={!canGenerateReport || reportState.pending || configured === false}
              onClick={() => void generateReport(session)}>
              {reportState.pending ? <><Loader2 size={17} className="spin" /> Generating…</> : <><Sparkles size={17} /> {session.report ? 'Regenerate report' : 'Generate report'}</>}
            </button>}
            {session.report && <>
              <button type="button" className="button secondary export-markdown" onClick={() => exportAiReport(session, session.report)}>
                <Download size={17} /> Download Markdown
              </button>
              <ExportReportPdfButton session={session} report={session.report} onComplete={() => announce('PDF report downloaded')} onError={message => announce(message)} />
            </>}
          </div>
        </div>

        <section className="session-banner" aria-label="Interview controls">
          <div className="waveform" aria-hidden="true">{wave.map((height, index) => <i key={index} style={{ '--height': height + 'px', '--delay': (index % 9) * -0.13 + 's' }} className={active && Object.values(sources).includes('connected') ? 'animated' : ''} />)}</div>
          <div className="session-identity">
            <div className="session-kicker"><span className={active ? 'session-pill live' : 'session-pill'}><span />{session.demo ? 'Demo session' : active ? 'Live session' : stopping ? 'Finishing' : ended ? 'Completed' : 'Ready to record'}</span></div>
            <h2>{session.name || 'New interview'}</h2>
            <p>{session.role || (ended ? 'Interview complete' : 'Add candidate details when you start live recording')}</p>
          </div>
          <div className="session-controls">
            <div className="session-clock"><Clock3 size={16} /><span>{clock(session.elapsed)}</span></div>
            {active ? <button type="button" className="button moment-button" onClick={markLiveMoment} title="Bookmark this point in the interview"><MapPin size={15} /> Mark moment</button> : null}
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
              {(ended || session.demo) && <button role="tab" aria-selected={tab === 'report'} onClick={() => setTab('report')}>Report {session.report && <span>AI</span>}</button>}
            </div>
            <div className="transcript-body" ref={transcript} role="tabpanel" aria-label={tab === 'transcript' ? 'Transcript' : tab === 'highlights' ? 'Highlights' : 'Report'}>
              {tab === 'report' ? <div className="workspace-report-panel">
                {session.report
                  ? <>
                    <div className="report-export-toolbar workspace-report-toolbar">
                      <button type="button" className="button secondary" onClick={() => exportAiReport(session, session.report)}><Download size={15} /> Export Markdown</button>
                      <ExportReportPdfButton session={session} report={session.report} onComplete={() => announce('PDF report downloaded')} />
                    </div>
                    <CandidateReport session={session} report={session.report} onJumpToEntry={jumpTo} compact />
                  </>
                  : <WorkspaceReportEmpty session={session} reportState={reportState} configured={configured} onGenerate={() => generateReport(session)} onGoReport={() => { setReportInterviewId('current'); setView('report'); }} />}
              </div> : tab === 'transcript' ? <>
                {session.entries.length === 0 && !Object.values(drafts).some(Boolean) && <div className="empty-state"><AudioLines size={25} /><strong>Waiting for speech</strong><p>Connect your mic and the candidate’s tab. Spoken segments will appear here.</p></div>}
                {session.entries.map(entry => <article key={entry.id} id={`entry-${entry.id}`} className={`entry ${selected === entry.id ? 'selected' : ''} ${session.pins.some(mark => mark.type === 'moment' && resolveMomentEntryId(session, mark) === entry.id) ? 'moment-marked' : ''}`} tabIndex={0}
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
                {!session.pins.length && <div className="empty-state"><Bookmark size={24} /><strong>No highlights yet</strong><p>During a live interview, use <strong>Mark moment</strong> to bookmark a timestamp. You can also pin Strong Signals and Red Flags from the transcript.</p></div>}
                {sortPinsByTime(session.pins).map(mark => <article className="pin-entry" key={mark.id}>
                  <div className="pin-meta"><span className={`pin-label ${mark.type}`}>{mark.type === 'strong' ? <Bookmark size={14} /> : mark.type === 'flag' ? <Flag size={14} /> : <MapPin size={14} />}{highlightLabels[mark.type] ?? mark.type}</span><time>{clock(mark.time)}</time><button className="icon-button remove" aria-label="Remove highlight" onClick={() => setSession(previous => ({ ...previous, pins: previous.pins.filter(item => item.id !== mark.id) }))}><X size={16} /></button></div>
                  <button type="button" className="quote-link" onClick={() => (mark.type === 'moment' ? jumpToMoment(mark) : jumpTo(mark.entryId))}>“{mark.quote}”</button>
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
              <div className="coverage"><div><strong>{covered} of {sessionRubric.length} covered</strong><span>{Math.round(covered / sessionRubric.length * 100)}%</span></div><progress value={covered} max={sessionRubric.length} aria-label="Rubric coverage" /></div>
              {rubricGroups.map(({ name, icon: Icon, color }) => <details key={name} className="skill" open>
                <summary><span className={`skill-icon ${color}`}><Icon size={16} /></span><strong>{name}</strong><span className="skill-count">{sessionRubric.filter(item => item.group === name && isCovered(session, item.id)).length}/{sessionRubric.filter(item => item.group === name).length}</span><ChevronDown className="chevron" size={15} /></summary>
                <div className="criteria">{sessionRubric.filter(item => item.group === name).map(item => <div className="criterion" key={item.id}>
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
        <label>Role<input name="role" value={draftRole} onChange={event => { setDraftRole(event.target.value); setRubricError(''); }} placeholder="e.g. Senior Backend Engineer" maxLength={100} required /></label>
        <label>Interview question<textarea name="question" value={draftInterviewQuestion} onChange={event => { setDraftInterviewQuestion(event.target.value); setRubricError(''); }} placeholder="e.g. Design a rate limiter for a public API." maxLength={1000} required /></label>
        <section className="rubric-builder" aria-label="Build interview rubric">
          <div className="rubric-builder-heading"><div><h3>Interview rubric</h3><p>Choose what the AI should track in this interview.</p></div><button type="button" className="text-button" onClick={() => setDraftRubric(rubric.map(item => ({ ...item })))}>Use starter rubric</button></div>
          <div className="rubric-builder-tabs" role="tablist" aria-label="Rubric creation method">
            <button type="button" role="tab" aria-selected={rubricMode === 'write'} className={rubricMode === 'write' ? 'active' : ''} onClick={() => setRubricMode('write')}>Write my own</button>
            <button type="button" role="tab" aria-selected={rubricMode === 'ai'} className={rubricMode === 'ai' ? 'active' : ''} onClick={() => setRubricMode('ai')}><Sparkles size={14} /> Generate with AI</button>
          </div>
          {rubricMode === 'ai' && <div className="rubric-ai-panel"><label>What should the AI emphasize? <span>Optional</span><textarea value={rubricFocus} onChange={event => setRubricFocus(event.target.value)} maxLength={500} placeholder="e.g. Focus on distributed systems, reliability, and operational trade-offs." /></label><button type="button" className="button secondary" onClick={() => void generateRubricFromAI()} disabled={rubricBusy || !draftRole.trim() || !draftInterviewQuestion.trim()}><Sparkles size={15} />{rubricBusy ? 'Generating…' : 'Generate rubric'}</button></div>}
          {rubricMode === 'write' && <div className="rubric-draft-list">{draftRubric.map((item, index) => <div className="rubric-draft-row" key={item.id}>
            <label><span>Category</span><input aria-label={`Criterion ${index + 1} category`} value={item.group} maxLength={60} onChange={event => { const value = event.target.value; setDraftRubric(previous => previous.map(row => row.id === item.id ? { ...row, group: value } : row)); setRubricError(''); }} required /></label>
            <label><span>Criterion</span><input aria-label={`Criterion ${index + 1}`} value={item.label} maxLength={160} placeholder="What should the candidate demonstrate?" onChange={event => { const value = event.target.value; setDraftRubric(previous => previous.map(row => row.id === item.id ? { ...row, label: value } : row)); setRubricError(''); }} required /></label>
            <button type="button" className="icon-button rubric-remove" aria-label={`Remove criterion ${index + 1}`} onClick={() => setDraftRubric(previous => previous.filter(row => row.id !== item.id))}><X size={16} /></button>
          </div>)}
            <button type="button" className="rubric-add" disabled={draftRubric.length >= 12} onClick={() => setDraftRubric(previous => [...previous, { id: `custom-${crypto.randomUUID()}`, group: 'Technical depth', label: '' }])}><Plus size={15} /> Add criterion <small>{draftRubric.length}/12</small></button>
          </div>}
          {rubricError && <p className="rubric-builder-error" role="alert">{rubricError}</p>}
        </section>
        <p className="form-note">Start with your microphone. Connect the candidate’s browser tab once the interview room opens. Audio is sent to Gemini for transcription. Your scorecard is saved to your account.</p>
        <div className="modal-actions"><button type="button" className="button secondary" onClick={() => setDialog('')}>Cancel</button><button className="button primary" disabled={configured !== true || rubricBusy}><Mic size={17} /> Start interview</button></div>
      </form> : <div className="help-content"><p><strong>Microphone</strong> captures the interviewer. Allow microphone access when prompted.</p><p><strong>Browser tab</strong> captures the candidate. In Chrome or Edge, choose the interview tab and enable <strong>Share tab audio</strong>.</p><p>Select a transcript line or drag to select part of a quote, then choose <strong>Strong Signal</strong> or <strong>Red Flag</strong>. End the interview to save the scorecard in this browser.</p></div>}
    </Modal>}
    <div className={`toast ${notice ? 'visible' : ''}`} role="status">{notice && <><Check size={16} /> {notice}</>}</div>
  </div>;
}

function WorkspaceReportEmpty({ session, reportState, configured, onGenerate, onGoReport }) {
  const canGenerate = session.entries.some(entry => entry.source === 'tab');
  return <div className="empty-state report-empty">
    <Sparkles size={25} />
    <strong>AI candidate report</strong>
    <p>Generate a structured hiring report from the transcript, rubric coverage, and highlights.</p>
    {reportState.error && <p className="error-note" role="alert">{reportState.error}</p>}
    <div className="report-action-row">
      <button type="button" className="button primary" disabled={!canGenerate || reportState.pending || configured === false} onClick={onGenerate}>
        {reportState.pending ? <><Loader2 size={15} className="spin" /> Generating…</> : <><Sparkles size={15} /> Generate report</>}
      </button>
      <button type="button" className="button secondary" onClick={onGoReport}>Open report page</button>
    </div>
  </div>;
}

