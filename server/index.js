import express from 'express';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import WebSocket, { WebSocketServer } from 'ws';
import { analyzeInterview, connectTranscriber, generateInterviewReport, generateInterviewRubric, streamInterviewAnswer } from './gemini.js';
import { refreshStoredReport, validReport } from '../src/lib/report.js';
import { randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { threadTitleFromMessages, toThreadDetail, toThreadSummary, validChatMessages } from './chat.js';
import { Account, ChatThread, connectDatabase, Interview } from './database.js';
import { createAuthentication } from './auth.js';
import { buildInterviewAskContext, transcriptEvidence } from './retrieval.js';
import { rubric, validRubric } from '../src/interview.js';

const key = process.env.GEMINI_API_KEY?.trim();
const port = Number(process.env.PORT || 4173);
const app = express();
const server = createServer(app);
const streams = new WebSocketServer({ noServer: true, maxPayload: 6400 });

async function sessionSecret() {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  const path = join(process.cwd(), '.session-secret');
  try { return (await readFile(path, 'utf8')).trim(); }
  catch {
    const secret = randomBytes(48).toString('base64url');
    await writeFile(path, secret, { mode: 0o600, flag: 'wx' }).catch(async () => {});
    return (await readFile(path, 'utf8')).trim();
  }
}

const authentication = createAuthentication(await sessionSecret(), process.env.COOKIE_SECURE === 'true');
await connectDatabase();

app.use(express.json({ limit: '96kb' }));
app.get('/api/status', (_req, res) => res.json({ configured: Boolean(key), database: true }));
app.post('/api/auth/register', authentication.register);
app.post('/api/auth/login', authentication.login);
app.post('/api/auth/logout', authentication.logout);
app.get('/api/auth/me', authentication.session, (req, res) => res.json({
  user: { id: String(req.user._id), name: req.user.name, email: req.user.email },
}));
app.get('/api/interviews', authentication.session, async (req, res) => {
  const interviews = await Interview.find({ owner: req.user._id }).sort({ updatedAt: -1 }).limit(50).lean();
  return res.json({ interviews: interviews.map(toInterview) });
});
app.put('/api/interviews/:id', authentication.session, async (req, res) => {
  const { interviewId, name, role, question, rubric: interviewRubric, elapsed, entries, pins, evidence, overrides, followup, report } = req.body ?? {};
  const criteria = interviewRubric === undefined ? rubric : interviewRubric;
  if (typeof interviewId !== 'string' || interviewId.length > 80 || typeof name !== 'string' || name.length > 80
      || typeof role !== 'string' || role.length > 100 || typeof question !== 'string' || !question.trim() || question.length > 1000
      || !validRubric(criteria)
      || !Number.isFinite(elapsed) || elapsed < 0 || !Array.isArray(entries) || entries.length > 500
      || !entries.every(validEntry) || !Array.isArray(pins) || pins.length > 500
      || !pins.every(validPin) || !plainObject(evidence) || !plainObject(overrides)
      || (report !== undefined && report !== null && !validReport(
        refreshStoredReport(report, criteria, entries, evidence, overrides),
        criteria, entries, pins,
      ))) {
    return res.status(400).json({ error: 'Invalid interview scorecard.' });
  }
  const update = {
    name, role, question, rubric: criteria, elapsed, entries, pins, evidence, overrides, followup, owner: req.user._id, interviewId,
  };
  if (report !== undefined) {
    update.report = report === null ? null : refreshStoredReport(report, criteria, entries, evidence, overrides);
    update.reportGeneratedAt = report?.generatedAt ? new Date(report.generatedAt) : null;
  }
  const interview = await Interview.findOneAndUpdate({ owner: req.user._id, interviewId }, {
    $set: update,
  }, { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true });
  return res.json({ interview: toInterview(interview.toObject()) });
});
app.delete('/api/interviews/:id', authentication.session, async (req, res) => {
  await Interview.deleteOne({ owner: req.user._id, interviewId: req.params.id });
  return res.json({ ok: true });
});
async function interviewOwned(ownerId, interviewId) {
  return Interview.exists({ owner: ownerId, interviewId });
}

app.get('/api/interviews/:id/chats', authentication.session, async (req, res) => {
  if (!await interviewOwned(req.user._id, req.params.id)) return res.status(404).json({ error: 'Interview not found.' });
  const threads = await ChatThread.find({ owner: req.user._id, interviewId: req.params.id }).sort({ updatedAt: -1 }).limit(40).lean();
  return res.json({ threads: threads.map(toThreadSummary) });
});
app.post('/api/interviews/:id/chats', authentication.session, async (req, res) => {
  if (!await interviewOwned(req.user._id, req.params.id)) return res.status(404).json({ error: 'Interview not found.' });
  const count = await ChatThread.countDocuments({ owner: req.user._id, interviewId: req.params.id });
  if (count >= 40) return res.status(400).json({ error: 'This interview already has 40 saved chats. Delete an old thread to start another.' });
  const title = typeof req.body?.title === 'string' ? req.body.title.trim().slice(0, 120) : '';
  const thread = await ChatThread.create({
    owner: req.user._id,
    interviewId: req.params.id,
    threadId: randomBytes(16).toString('hex'),
    title,
    messages: [],
  });
  return res.status(201).json({ thread: toThreadDetail(thread.toObject()) });
});
app.get('/api/interviews/:id/chats/:threadId', authentication.session, async (req, res) => {
  const thread = await ChatThread.findOne({ owner: req.user._id, interviewId: req.params.id, threadId: req.params.threadId }).lean();
  if (!thread) return res.status(404).json({ error: 'Chat not found.' });
  return res.json({ thread: toThreadDetail(thread) });
});
app.put('/api/interviews/:id/chats/:threadId', authentication.session, async (req, res) => {
  const { messages, title } = req.body ?? {};
  if (!validChatMessages(messages)) return res.status(400).json({ error: 'Invalid chat messages.' });
  const nextTitle = title === undefined
    ? undefined
    : (typeof title === 'string' ? title.trim().slice(0, 120) : '');
  const thread = await ChatThread.findOne({ owner: req.user._id, interviewId: req.params.id, threadId: req.params.threadId });
  if (!thread) return res.status(404).json({ error: 'Chat not found.' });
  thread.messages = messages;
  if (nextTitle !== undefined) thread.title = nextTitle;
  else if (!thread.title) thread.title = threadTitleFromMessages(messages);
  await thread.save();
  return res.json({ thread: toThreadDetail(thread.toObject()) });
});
app.delete('/api/interviews/:id/chats/:threadId', authentication.session, async (req, res) => {
  const result = await ChatThread.deleteOne({ owner: req.user._id, interviewId: req.params.id, threadId: req.params.threadId });
  if (!result.deletedCount) return res.status(404).json({ error: 'Chat not found.' });
  return res.json({ ok: true });
});

app.post('/api/interviews/:id/ask', authentication.session, async (req, res) => {
  if (!key) return res.status(503).json({ error: 'Set GEMINI_API_KEY to ask questions about past interviews.' });
  const question = typeof req.body?.question === 'string' ? req.body.question.trim() : '';
  if (!question || question.length > 500) return res.status(400).json({ error: 'Enter a question up to 500 characters.' });
  const history = req.body?.history ?? [];
  if (!Array.isArray(history) || history.length > 12 || !history.every(message => message
      && ['user', 'model'].includes(message.role) && typeof message.text === 'string' && message.text.length <= 2000)
      || history.reduce((length, message) => length + message.text.length, 0) > 12_000) {
    return res.status(400).json({ error: 'Conversation context is too long. Start a new chat to continue.' });
  }
  const interview = await Interview.findOne({ owner: req.user._id, interviewId: req.params.id }).lean();
  if (!interview) return res.status(404).json({ error: 'Interview not found.' });
  const saved = toInterview(interview);
  const evidence = transcriptEvidence([saved]);
  const transcript = saved.entries.map(entry => ({
    id: `${saved.id}:${entry.id}`,
    speaker: entry.source === 'tab' ? 'Candidate' : 'Interviewer',
    text: entry.text,
    time: entry.time,
  }));
  res.status(200).set({
    'content-type': 'application/x-ndjson; charset=utf-8',
    'cache-control': 'no-cache, no-transform',
    'connection': 'keep-alive',
    'x-accel-buffering': 'no',
  });
  res.flushHeaders();
  res.socket?.setNoDelay?.(true);
  const send = event => {
    res.write(`${JSON.stringify(event)}\n`);
    if (typeof res.flush === 'function') res.flush();
  };
  if (!transcript.length) {
    send({ type: 'done', answer: 'This interview has no saved transcript yet.', citations: [] });
    return res.end();
  }
  const controller = new AbortController();
  res.on('close', () => { if (!res.writableEnded) controller.abort(); });
  try {
    const result = await streamInterviewAnswer(
      key,
      question,
      evidence,
      transcript,
      history,
      text => send({ type: 'delta', text }),
      controller.signal,
      buildInterviewAskContext(saved),
    );
    send({ type: 'done', ...result });
    return res.end();
  } catch (error) {
    const message = /^Gemini answer returned HTTP \d+\.$/.test(error.message)
      ? error.message : 'Gemini could not finish this answer. Try again.';
    if (!res.destroyed) { send({ type: 'error', error: message }); res.end(); }
  }
});
app.post('/api/analyze', authentication.session, async (req, res) => {
  if (!key) return res.status(503).json({ error: 'Set GEMINI_API_KEY to enable live analysis.' });
  const { question, entries, rubric: interviewRubric } = req.body ?? {};
  const criteria = interviewRubric === undefined ? rubric : interviewRubric;
  if (typeof question !== 'string' || question.length > 1000 || !Array.isArray(entries)
      || !validRubric(criteria)
      || entries.length > 40 || !entries.every(e => e && ['mic', 'tab'].includes(e.source)
      && typeof e.id === 'string' && typeof e.text === 'string' && e.text.length <= 4000)) {
    return res.status(400).json({ error: 'Invalid interview context.' });
  }
  if (!entries.some(entry => entry.source === 'tab')) return res.json({ evidence: {}, followup: null });
  try {
    return res.json(await analyzeInterview(key, question, entries, criteria));
  } catch (error) {
    const message = /^Gemini analysis returned HTTP \d+\.$/.test(error.message)
      ? error.message : 'Gemini analysis is unavailable. You can retry from the suggestions panel.';
    return res.status(502).json({ error: message });
  }
});
app.post('/api/report/generate', authentication.session, async (req, res) => {
  if (!key) return res.status(503).json({ error: 'Set GEMINI_API_KEY to generate candidate reports.' });
  const payload = req.body ?? {};
  const criteria = payload.rubric === undefined ? rubric : payload.rubric;
  if (typeof payload.name !== 'string' || !payload.name.trim() || payload.name.length > 80
      || typeof payload.role !== 'string' || payload.role.length > 100
      || typeof payload.question !== 'string' || !payload.question.trim() || payload.question.length > 1000
      || !validRubric(criteria) || !Number.isFinite(payload.elapsed) || payload.elapsed < 0
      || !Array.isArray(payload.entries) || payload.entries.length > 500 || !payload.entries.every(validEntry)
      || !Array.isArray(payload.pins) || payload.pins.length > 500 || !payload.pins.every(validPin)
      || !plainObject(payload.evidence) || !plainObject(payload.overrides)) {
    return res.status(400).json({ error: 'Invalid interview context for report generation.' });
  }
  if (!payload.entries.some(entry => entry.source === 'tab')) {
    return res.status(400).json({ error: 'Add candidate transcript segments before generating a report.' });
  }
  try {
    const report = await generateInterviewReport(key, {
      name: payload.name.trim(),
      role: payload.role.trim(),
      question: payload.question.trim(),
      rubric: criteria,
      elapsed: payload.elapsed,
      entries: payload.entries,
      pins: payload.pins,
      evidence: payload.evidence,
      overrides: payload.overrides,
      followup: payload.followup ?? null,
    });
    return res.json({ report });
  } catch (error) {
    const message = /^Gemini report returned HTTP \d+\.$/.test(error.message)
      ? error.message : error.message === 'Gemini returned an invalid evaluation report.'
        ? error.message : 'Gemini could not generate a report. Try again.';
    return res.status(502).json({ error: message });
  }
});
app.post('/api/interviews/:id/report/generate', authentication.session, async (req, res) => {
  if (!key) return res.status(503).json({ error: 'Set GEMINI_API_KEY to generate candidate reports.' });
  const interview = await Interview.findOne({ owner: req.user._id, interviewId: req.params.id }).lean();
  if (!interview) return res.status(404).json({ error: 'Interview not found.' });
  const saved = toInterview(interview);
  if (!saved.entries.some(entry => entry.source === 'tab')) {
    return res.status(400).json({ error: 'Add candidate transcript segments before generating a report.' });
  }
  try {
    const report = await generateInterviewReport(key, saved);
    await Interview.updateOne({ owner: req.user._id, interviewId: req.params.id }, {
      $set: { report, reportGeneratedAt: new Date(report.generatedAt) },
    });
    return res.json({ report });
  } catch (error) {
    const message = /^Gemini report returned HTTP \d+\.$/.test(error.message)
      ? error.message : error.message === 'Gemini returned an invalid evaluation report.'
        ? error.message : 'Gemini could not generate a report. Try again.';
    return res.status(502).json({ error: message });
  }
});
app.post('/api/rubric/generate', authentication.session, async (req, res) => {
  if (!key) return res.status(503).json({ error: 'Set GEMINI_API_KEY to generate a rubric with AI.' });
  const { role, question, focus = '' } = req.body ?? {};
  if (typeof role !== 'string' || !role.trim() || role.length > 100
      || typeof question !== 'string' || !question.trim() || question.length > 1000
      || typeof focus !== 'string' || focus.length > 500) {
    return res.status(400).json({ error: 'Add a role and interview question before generating a rubric.' });
  }
  try {
    return res.json({ rubric: await generateInterviewRubric(key, role.trim(), question.trim(), focus.trim()) });
  } catch (error) {
    const message = /^Gemini rubric returned HTTP \d+\.$/.test(error.message)
      ? error.message : 'Gemini could not generate a rubric. Try again.';
    return res.status(502).json({ error: message });
  }
});

server.on('upgrade', async (req, socket, head) => {
  if (req.url !== '/api/transcribe') return;
  const origin = req.headers.origin;
  if (origin && origin !== 'http://' + req.headers.host && origin !== 'https://' + req.headers.host) {
    socket.end('HTTP/1.1 403 Forbidden\r\n\r\n');
    return;
  }
  try {
    const user = await authentication.authenticatedUser(req);
    if (!user) {
      socket.end('HTTP/1.1 401 Unauthorized\r\n\r\n');
      return;
    }
  } catch {
    socket.end('HTTP/1.1 503 Service Unavailable\r\n\r\n');
    return;
  }
  streams.handleUpgrade(req, socket, head, connection => streams.emit('connection', connection));
});

streams.on('connection', client => {
  const send = (type, text) => {
    if (client.readyState === WebSocket.OPEN) client.send(JSON.stringify({ type, text }));
  };
  if (!key) {
    send('error', 'Set GEMINI_API_KEY to enable live transcription.');
    client.close();
    return;
  }

  let active, draining, renewal, timeout, ending;
  let ready = false;
  let connectedBefore = false;
  let finished = false;
  let attempts = 0;
  let pending = [];

  function connect() {
    if (finished || client.readyState !== WebSocket.OPEN) return;
    ready = false;
    clearTimeout(timeout);
    timeout = setTimeout(() => fail('Gemini did not open the transcription session.'), 15_000);
    const upstream = connectTranscriber(key, (type, data) => {
      if (upstream !== active) {
        if (type === 'final' && upstream === draining) send(type, data);
        return;
      }
      if (type === 'ready') {
        clearTimeout(timeout);
        ready = true;
        connectedBefore = true;
        const resumed = attempts > 0;
        attempts = 0;
        send('ready', resumed ? 'Audio reconnected.' : undefined);
        for (const chunk of pending) upstream.send(chunk);
        pending = [];
        renewal = setTimeout(rotate, 9 * 60 * 1000);
      } else if (type === 'closed') {
        if (finished) closeClient();
        else if (connectedBefore && attempts < 2) {
          attempts += 1;
          clearTimeout(renewal);
          connect();
        } else fail(`Gemini closed the audio session (${data}). Check key access and quota.`);
      } else if (type === 'renew') {
        if (!finished) rotate();
      } else if (type === 'error') {
        fail(data);
      } else {
        send(type, data);
      }
    });
    active = upstream;
  }

  function rotate() {
    clearTimeout(renewal);
    draining?.close();
    const previous = active;
    draining = previous;
    previous.finish();
    const release = setTimeout(() => {
      previous.close();
      if (draining === previous) draining = undefined;
    }, 2200);
    release.unref();
    connect();
  }

  function closeClient() {
    send('ended');
    client.close(1000);
  }

  function fail(message) {
    send('error', message);
    client.close(1011);
  }

  client.on('error', () => {});
  client.on('close', () => {
    clearTimeout(ending);
    clearTimeout(timeout);
    clearTimeout(renewal);
    active?.close();
    draining?.close();
  });
  client.on('message', (data, binary) => {
    if (finished) return;
    if (!binary) {
      if (data.toString() === 'end') {
        finished = true;
        clearTimeout(renewal);
        active?.finish();
        ending = setTimeout(closeClient, 2200);
      }
      return;
    }
    if (data.length % 2 !== 0 || !data.length) return;
    if (ready) active.send(data);
    else {
      pending.push(data);
      if (pending.length > 150) pending.shift();
    }
  });
  connect();
});

if (process.argv.includes('--dev')) {
  const { createServer: createViteServer } = await import('vite');
  const vite = await createViteServer({ server: { middlewareMode: true, hmr: { server } }, appType: 'spa' });
  app.use(vite.middlewares);
} else {
  const dist = fileURLToPath(new URL('../dist/', import.meta.url));
  app.use(express.static(dist));
  const spa = (_req, res) => res.sendFile('index.html', { root: dist });
  app.get('/', spa);
  app.get('/app', spa);
  app.get('/app/*', spa);
}

server.listen(port, '127.0.0.1', () => {
  console.log(`HireLens running at http://localhost:${port}`);
});

function toInterview(interview) {
  const criteria = interview.rubric?.length ? interview.rubric : rubric;
  const entries = interview.entries ?? [];
  const evidence = interview.evidence ?? {};
  const overrides = interview.overrides ?? {};
  return {
    id: interview.interviewId, name: interview.name, role: interview.role, question: interview.question,
    rubric: criteria,
    elapsed: interview.elapsed, entries, pins: interview.pins ?? [],
    evidence, overrides, followup: interview.followup ?? null,
    report: refreshStoredReport(interview.report, criteria, entries, evidence, overrides),
    reportGeneratedAt: interview.reportGeneratedAt ? new Date(interview.reportGeneratedAt).toISOString() : null,
    status: 'done',
  };
}

function plainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validEntry(entry) {
  return plainObject(entry) && typeof entry.id === 'string' && entry.id.length <= 80
    && ['mic', 'tab'].includes(entry.source) && typeof entry.text === 'string' && entry.text.length <= 4000
    && Number.isFinite(entry.time) && entry.time >= 0;
}

function validPin(pin) {
  return plainObject(pin) && typeof pin.id === 'string' && pin.id.length <= 80
    && ['strong', 'flag', 'moment'].includes(pin.type) && typeof pin.entryId === 'string'
    && typeof pin.quote === 'string' && pin.quote.length <= 4000
    && Number.isFinite(pin.time) && pin.time >= 0;
}
