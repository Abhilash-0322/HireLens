import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import mongoose from 'mongoose';

const databaseName = `hirelens_test_${process.pid}`;
const port = 43000 + (process.pid % 10000);
const origin = `http://127.0.0.1:${port}`;
let server;

async function request(path, options = {}, cookie = '') {
  return fetch(origin + path, { ...options, headers: {
    ...(options.body ? { 'content-type': 'application/json' } : {}),
    ...(cookie ? { cookie } : {}), ...options.headers,
  } });
}

function sessionCookie(response) {
  return response.headers.get('set-cookie')?.split(';', 1)[0];
}

test('accounts authenticate and MongoDB interview records stay private to their owner', async t => {
  server = spawn(process.execPath, ['--env-file-if-exists=.env', 'server/index.js'], {
    cwd: process.cwd(), stdio: 'ignore', env: {
      ...process.env, PORT: String(port), GEMINI_API_KEY: '', SESSION_SECRET: 'integration-test-secret',
      MONGODB_URI: `mongodb://127.0.0.1:27017/${databaseName}`,
    },
  });
  t.after(async () => {
    server.kill('SIGTERM');
    await new Promise(resolve => server.once('exit', resolve));
    await mongoose.connect(`mongodb://127.0.0.1:27017/${databaseName}`);
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  let available = false;
  for (let attempt = 0; attempt < 50; attempt += 1) {
    try {
      const health = await request('/api/status');
      if (health.ok) { available = true; break; }
    } catch { /* Wait for the server to connect to MongoDB. */ }
    await new Promise(resolve => setTimeout(resolve, 100));
  }
  assert.equal(available, true, 'server starts with local MongoDB');

  const registration = await request('/api/auth/register', {
    method: 'POST', body: JSON.stringify({ name: 'Owner', email: 'OWNER@example.com', password: 'first-secret-pass' }),
  });
  assert.equal(registration.status, 201);
  const ownerCookie = sessionCookie(registration);
  assert.match(ownerCookie, /^hirelens_session=/);
  assert.match(registration.headers.get('set-cookie'), /HttpOnly/);
  assert.match(registration.headers.get('set-cookie'), /SameSite=Lax/);

  const duplicate = await request('/api/auth/register', {
    method: 'POST', body: JSON.stringify({ name: 'Copy', email: 'owner@example.com', password: 'other-secret-pass' }),
  });
  assert.equal(duplicate.status, 409);

  const badLogin = await request('/api/auth/login', {
    method: 'POST', body: JSON.stringify({ email: 'owner@example.com', password: 'wrong-password' }),
  });
  assert.equal(badLogin.status, 401);
  const privateList = await request('/api/interviews');
  assert.equal(privateList.status, 401);

  const scorecard = {
    interviewId: 'private-round', name: 'Candidate A', role: 'Engineer', question: 'Design an API.', elapsed: 45,
    entries: [{ id: 'entry-1', source: 'tab', text: 'Candidate answer.', time: 9 }],
    pins: [{ id: 'pin-1', type: 'strong', entryId: 'entry-1', quote: 'Candidate answer.', time: 9 }],
    evidence: {}, overrides: {}, followup: null,
  };
  const saved = await request('/api/interviews/private-round', { method: 'PUT', body: JSON.stringify(scorecard) }, ownerCookie);
  assert.equal(saved.status, 200);
  assert.equal((await saved.json()).interview.entries[0].text, 'Candidate answer.');

  const createdChat = await request('/api/interviews/private-round/chats', { method: 'POST', body: '{}' }, ownerCookie);
  assert.equal(createdChat.status, 201);
  const threadId = (await createdChat.json()).thread.id;
  const savedChat = await request(`/api/interviews/private-round/chats/${threadId}`, {
    method: 'PUT',
    body: JSON.stringify({ messages: [
      { id: 'u1', role: 'user', text: 'What did they say?' },
      { id: 'a1', role: 'assistant', text: 'Candidate answer.', citations: [] },
    ] }),
  }, ownerCookie);
  assert.equal(savedChat.status, 200);
  assert.equal((await savedChat.json()).thread.messageCount, 2);

  const secondRegistration = await request('/api/auth/register', {
    method: 'POST', body: JSON.stringify({ name: 'Second', email: 'second@example.com', password: 'second-secret-pass' }),
  });
  const secondCookie = sessionCookie(secondRegistration);
  assert.equal(secondRegistration.status, 201);
  assert.deepEqual((await (await request('/api/interviews', {}, secondCookie)).json()).interviews, []);
  assert.equal((await request('/api/interviews/private-round', { method: 'DELETE' }, secondCookie)).status, 200);
  assert.equal((await request(`/api/interviews/private-round/chats/${threadId}`, {}, secondCookie)).status, 404);
  assert.equal((await (await request('/api/interviews', {}, ownerCookie)).json()).interviews.length, 1);

  const login = await request('/api/auth/login', {
    method: 'POST', body: JSON.stringify({ email: 'owner@example.com', password: 'first-secret-pass' }),
  });
  assert.equal(login.status, 200);
  assert.equal((await (await request('/api/interviews', {}, sessionCookie(login))).json()).interviews.length, 1);

  const logout = await request('/api/auth/logout', { method: 'POST' }, ownerCookie);
  assert.match(logout.headers.get('set-cookie'), /Max-Age=0/);
});
