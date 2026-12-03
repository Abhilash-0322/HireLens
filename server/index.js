import express from 'express';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import WebSocket, { WebSocketServer } from 'ws';
import { analyzeInterview, connectTranscriber, streamInterviewAnswer } from './gemini.js';
import { randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { Account, connectDatabase, Interview } from './database.js';
import { createAuthentication } from './auth.js';
import { transcriptEvidence } from './retrieval.js';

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
  const { interviewId, name, role, question, elapsed, entries, pins, evidence, overrides, followup } = req.body ?? {};
  if (typeof interviewId !== 'string' || interviewId.length > 80 || typeof name !== 'string' || name.length > 80
      || typeof role !== 'string' || role.length > 100 || typeof question !== 'string' || !question.trim() || question.length > 1000
      || !Number.isFinite(elapsed) || elapsed < 0 || !Array.isArray(entries) || entries.length > 500
      || !entries.every(validEntry) || !Array.isArray(pins) || pins.length > 500
      || !pins.every(validPin) || !plainObject(evidence) || !plainObject(overrides)) {
    return res.status(400).json({ error: 'Invalid interview scorecard.' });
  }
  const interview = await Interview.findOneAndUpdate({ owner: req.user._id, interviewId }, {
    $set: { name, role, question, elapsed, entries, pins, evidence, overrides, followup, owner: req.user._id, interviewId },
  }, { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true });
  return res.json({ interview: toInterview(interview.toObject()) });
});
app.delete('/api/interviews/:id', authentication.session, async (req, res) => {
  await Interview.deleteOne({ owner: req.user._id, interviewId: req.params.id });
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
  res.status(200).set({ 'content-type': 'application/x-ndjson; charset=utf-8', 'cache-control': 'no-cache, no-transform', 'x-accel-buffering': 'no' });
  res.flushHeaders();
  const send = event => res.write(`${JSON.stringify(event)}\n`);
  if (!transcript.length) {
    send({ type: 'done', answer: 'This interview has no saved transcript yet.', citations: [] });
    return res.end();
  }
  const controller = new AbortController();
  res.on('close', () => { if (!res.writableEnded) controller.abort(); });
  try {
    const result = await streamInterviewAnswer(key, question, evidence, transcript, history, text => send({ type: 'delta', text }), controller.signal);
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
  const { question, entries } = req.body ?? {};
  if (typeof question !== 'string' || question.length > 1000 || !Array.isArray(entries)
      || entries.length > 40 || !entries.every(e => e && ['mic', 'tab'].includes(e.source)
      && typeof e.id === 'string' && typeof e.text === 'string' && e.text.length <= 4000)) {
    return res.status(400).json({ error: 'Invalid interview context.' });
  }
  if (!entries.some(entry => entry.source === 'tab')) return res.json({ evidence: {}, followup: null });
  try {
    return res.json(await analyzeInterview(key, question, entries));
  } catch (error) {
    const message = /^Gemini analysis returned HTTP \d+\.$/.test(error.message)
      ? error.message : 'Gemini analysis is unavailable. You can retry from the suggestions panel.';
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
  app.get('/', (_req, res) => res.sendFile('index.html', { root: dist }));
}

server.listen(port, '127.0.0.1', () => {
  console.log(`HireLens running at http://localhost:${port}`);
});

function toInterview(interview) {
  return {
    id: interview.interviewId, name: interview.name, role: interview.role, question: interview.question,
    elapsed: interview.elapsed, entries: interview.entries ?? [], pins: interview.pins ?? [],
    evidence: interview.evidence ?? {}, overrides: interview.overrides ?? {}, followup: interview.followup ?? null,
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
    && ['strong', 'flag'].includes(pin.type) && typeof pin.entryId === 'string'
    && typeof pin.quote === 'string' && pin.quote.length <= 4000
    && Number.isFinite(pin.time) && pin.time >= 0;
}
