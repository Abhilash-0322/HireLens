import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test('demo highlights, evidence, scorecard controls and export', async ({ page }) => {
  await page.route('/api/auth/me', route => route.fulfill({ json: { user: { id: 'user1', name: 'Interviewer', email: 'owner@example.com' } } }));
  await page.route('/api/interviews', route => route.fulfill({ json: { interviews: [] } }));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Interview room' })).toBeVisible();
  await expect(page.getByText('3 of 6 covered')).toBeVisible();
  await page.getByText('Explains trade-offs and failure modes').click();
  await expect(page.getByText('4 of 6 covered')).toBeVisible();
  await page.getByRole('button', { name: 'Show evidence for Defines components and data flow' }).click();
  const selected = page.locator('article.selected p');
  await expect(selected).toContainText('I’d use a token bucket');
  await selected.evaluate(p => {
    const range = document.createRange();
    range.setStart(p.firstChild, 0);
    range.setEnd(p.firstChild, 'I’d use a token bucket'.length);
    window.getSelection().removeAllRanges();
    window.getSelection().addRange(range);
    p.click();
  });
  await page.getByRole('button', { name: 'Red Flag' }).click();
  await expect(page.getByRole('status')).toContainText('Red Flag pinned');
  await page.getByRole('tab', { name: 'Highlights' }).click();
  await expect(page.getByRole('button', { name: '“I’d use a token bucket”' })).toBeVisible();
  const downloadReady = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export scorecard' }).click();
  const download = await downloadReady;
  expect(download.suggestedFilename()).toBe('hirelens-jordan-lee.md');
  expect(await readFile(await download.path(), 'utf8')).toContain('00:54 · Red Flag · “I’d use a token bucket”');
  await page.getByRole('button', { name: '“I’d use a token bucket”' }).click();
  await expect(selected).toContainText('I’d use a token bucket');
});

test('live UI routes both sources, applies analysis, and reopens saved interview', async ({ page }) => {
  await page.addInitScript(() => {
    const simulateSource = async () => {
      const context = new AudioContext();
      await context.resume();
      const destination = context.createMediaStreamDestination();
      const oscillator = context.createOscillator();
      oscillator.connect(destination);
      oscillator.start();
      const track = destination.stream.getAudioTracks()[0];
      const stop = track.stop.bind(track);
      track.stop = () => { stop(); void context.close(); };
      return destination.stream;
    };
    navigator.mediaDevices.getUserMedia = simulateSource;
    navigator.mediaDevices.getDisplayMedia = simulateSource;
  });
  await page.route('/api/status', route => route.fulfill({ json: { configured: true } }));
  await page.route('/api/auth/me', route => route.fulfill({ json: { user: { id: 'user1', name: 'Interviewer', email: 'owner@example.com' } } }));
  const savedInterviews = [];
  await page.route('/api/interviews', route => route.fulfill({ json: { interviews: savedInterviews } }));
  await page.route('**/api/interviews/*', route => {
    const interview = { ...route.request().postDataJSON(), id: route.request().url().split('/').at(-1), status: 'done' };
    savedInterviews.splice(0, savedInterviews.length, interview);
    return route.fulfill({ json: { interview } });
  });
  await page.route('/api/analyze', async route => {
    const { entries } = route.request().postDataJSON();
    const candidate = entries.findLast(entry => entry.source === 'tab');
    expect(candidate?.text).toContain('Redis');
    await route.fulfill({ json: {
      evidence: { architecture: candidate.id },
      followup: { question: 'How would you handle a Redis outage?', reason: 'Failure behavior is still open.' },
    } });
  });
  let streams = 0;
  await page.routeWebSocket(/\/api\/transcribe$/, ws => {
    const index = streams++;
    let sent = false;
    ws.send(JSON.stringify({ type: 'ready' }));
    ws.onMessage(data => {
      if (data === 'end') { ws.close({ code: 1000 }); return; }
      if (sent) return;
      sent = true;
      expect(data.byteLength).toBe(3200);
      ws.send(JSON.stringify({ type: 'interim', text: index ? 'I would…' : 'Design…' }));
      ws.send(JSON.stringify({ type: 'final', text: index ? 'I would use Redis for a token bucket.' : 'Design a rate limiter.' }));
    });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'New interview' }).click();
  await page.getByLabel('Candidate name').fill('Taylor Chen');
  await page.getByLabel('Role', { exact: true }).fill('Backend engineer');
  await page.getByLabel('Interview question').fill('Design a rate limiter.');
  await page.getByRole('button', { name: 'Start interview', exact: true }).click();
  await expect(page.getByText('Design a rate limiter.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /Browser tab Candidate Connect/ }).click();
  await expect(page.getByText('I would use Redis for a token bucket.')).toBeVisible();
  await expect(page.getByText('How would you handle a Redis outage?')).toBeVisible();
  await expect(page.getByText('1 of 6 covered')).toBeVisible();
  await page.getByRole('button', { name: 'End interview' }).click();
  await expect(page.getByText('Scorecard saved in this browser')).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Past interviews' }).click();
  await page.getByRole('button', { name: /Taylor Chen/ }).click();
  await expect(page.getByText('I would use Redis for a token bucket.')).toBeVisible();
  expect(streams).toBe(2);
});

test('mobile workspace fits viewport and capture instructions open', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route('/api/auth/me', route => route.fulfill({ json: { user: { id: 'user1', name: 'Interviewer', email: 'owner@example.com' } } }));
  await page.route('/api/interviews', route => route.fulfill({ json: { interviews: [] } }));
  await page.goto('/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.getByRole('button', { name: 'Capture guide' }).click();
  await expect(page.getByRole('dialog')).toContainText('Share tab audio');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('registers and signs in through the local account form', async ({ page }) => {
  await page.route('/api/auth/me', route => route.fulfill({ status: 401, json: { error: 'Sign in first.' } }));
  await page.route('/api/auth/register', route => route.fulfill({ status: 201, json: { user: { id: 'user1', name: 'Morgan Yu', email: 'morgan@example.com' } } }));
  await page.route('/api/interviews', route => route.fulfill({ json: { interviews: [] } }));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  await page.getByRole('button', { name: /Create an account/ }).click();
  await page.getByLabel('Your name').fill('Morgan Yu');
  await page.getByLabel('Email address').fill('morgan@example.com');
  await page.getByLabel('Password').fill('long-enough-password');
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Interview room' })).toBeVisible();
  await expect(page.getByText('morgan@example.com')).toBeVisible();
});

test('asks about one selected interview and opens the cited transcript entry', async ({ page }) => {
  const saved = {
    id: 'round-a', name: 'Sam Rivera', role: 'Engineer', question: 'Design a checkout service.', elapsed: 42,
    entries: [
      { id: 'q1', source: 'mic', text: 'How would you set pricing for the service?', time: 8 },
      { id: 'a1', source: 'tab', text: 'We decided to charge $12 per account each month.', time: 21 },
    ], pins: [], evidence: {}, overrides: {}, followup: null,
  };
  await page.route('/api/auth/me', route => route.fulfill({ json: { user: { id: 'user1', name: 'Interviewer', email: 'owner@example.com' } } }));
  await page.route('/api/interviews', route => route.fulfill({ json: { interviews: [saved] } }));
  await page.route('/api/interviews/round-a/ask', async route => {
    const request = route.request().postDataJSON();
    const firstTurn = request.question.startsWith('What did the candidate decide')
    const answer = firstTurn
      ? 'Sam said they decided to charge $12 per account each month.'
      : 'The candidate described a recurring monthly subscription.';
    if (firstTurn) {
      expect(request.history).toEqual([]);
    } else {
      expect(request.history).toEqual([
        { role: 'user', text: 'What did the candidate decide about pricing?' },
        { role: 'model', text: 'Sam said they decided to charge $12 per account each month.' },
      ]);
    }
    const citation = { id: 'round-a:a1', interviewId: 'round-a', candidate: 'Sam Rivera', role: 'Engineer',
      interviewQuestion: saved.question, question: saved.entries[0].text, answer: saved.entries[1].text, time: 21 };
    await route.fulfill({ status: 200, contentType: 'application/x-ndjson', body: [
      { type: 'delta', text: answer },
      { type: 'done', answer, citations: [citation] },
    ].map(event => JSON.stringify(event)).join('\n') + '\n' });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Ask AI' }).first().click();
  await page.getByLabel('Interview', { exact: true }).selectOption('round-a');
  await expect(page.getByText('What would you like to know?')).toBeVisible();
  await page.getByLabel('Ask a question about this interview').fill('What did the candidate decide about pricing?');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText('Sam said they decided to charge $12 per account each month.')).toBeVisible();
  await expect(page.getByText('Sources from transcript')).toBeVisible();
  await page.getByLabel('Ask a question about this interview').fill('Why did they choose monthly pricing?');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText('The candidate described a recurring monthly subscription.')).toBeVisible();
  await page.getByRole('button', { name: /We decided to charge \$12 per account/ }).first().click();
  await expect(page.getByRole('heading', { name: 'Interview room' })).toBeVisible();
  await expect(page.locator('article.selected')).toContainText('We decided to charge $12 per account each month.');
});
