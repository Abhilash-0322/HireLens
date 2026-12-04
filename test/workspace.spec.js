import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test('demo highlights, evidence, scorecard controls and export', async ({ page }) => {
  await page.route('/api/auth/me', route => route.fulfill({ json: { user: { id: 'user1', name: 'Interviewer', email: 'owner@example.com' } } }));
  await page.route('/api/interviews', route => route.fulfill({ json: { interviews: [] } }));
  await page.goto('/app');
  await expect(page.getByRole('heading', { name: 'Interview room' })).toBeVisible();
  await expect(page.getByText('Waiting for speech')).toBeVisible();
  await page.getByRole('button', { name: 'Past interviews' }).click();
  await page.getByRole('button', { name: 'Open demo session' }).click();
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
  await page.getByRole('button', { name: 'Export transcript PDF' }).click();
  const download = await downloadReady;
  expect(download.suggestedFilename()).toBe('hirelens-transcript-jordan-lee.pdf');
  expect((await readFile(await download.path())).length).toBeGreaterThan(400);
  await page.getByRole('button', { name: '“I’d use a token bucket”' }).click();
  await expect(selected).toContainText('I’d use a token bucket');
});

test('live interview applies its AI-generated rubric and reopens that scorecard', async ({ page }) => {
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
  const generatedRubric = [
    { id: 'ai-1-reliability', group: 'Reliability', label: 'Explains how the design handles outages' },
    { id: 'ai-2-distribution', group: 'Scalability', label: 'Reasons about coordination across servers' },
    { id: 'ai-3-consistency', group: 'Data modeling', label: 'Identifies consistency requirements' },
    { id: 'ai-4-observability', group: 'Operations', label: 'Describes useful monitoring signals' },
    { id: 'ai-5-communication', group: 'Communication', label: 'Explains key decisions clearly' },
  ];
  await page.route('/api/rubric/generate', async route => {
    expect(route.request().postDataJSON()).toMatchObject({ role: 'Backend engineer', question: 'Design a rate limiter.' });
    await route.fulfill({ json: { rubric: generatedRubric } });
  });
  await page.route('**/api/interviews/*', route => {
    const interview = { ...route.request().postDataJSON(), id: route.request().url().split('/').at(-1), status: 'done' };
    savedInterviews.splice(0, savedInterviews.length, interview);
    return route.fulfill({ json: { interview } });
  });
  await page.route('/api/analyze', async route => {
    const { entries, rubric: criteria } = route.request().postDataJSON();
    const candidate = entries.findLast(entry => entry.source === 'tab');
    expect(candidate?.text).toContain('Redis');
    expect(criteria[0]).toEqual({ ...generatedRubric[0], label: 'Explains failure handling for the design' });
    await route.fulfill({ json: {
      evidence: { [criteria[0].id]: candidate.id },
      followup: { question: 'How would you handle a Redis outage?', reason: 'Failure behavior is still open.' },
    } });
  });
  let streams = 0;
  await page.routeWebSocket(/\/(api\/transcribe|hirelens-ws\/transcribe)$/, ws => {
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
  await page.goto('/app');
  await page.getByRole('button', { name: 'New interview' }).click();
  await page.getByLabel('Candidate name').fill('Taylor Chen');
  await page.getByLabel('Role', { exact: true }).fill('Backend engineer');
  await page.getByLabel('Interview question').fill('Design a rate limiter.');
  await page.getByRole('tab', { name: 'Generate with AI' }).click();
  await page.getByLabel(/What should the AI emphasize/).fill('Focus on distributed systems reliability.');
  await page.getByRole('button', { name: 'Generate rubric' }).click();
  await expect(page.getByLabel('Criterion 1', { exact: true })).toHaveValue(generatedRubric[0].label);
  await page.getByLabel('Criterion 1', { exact: true }).fill('Explains failure handling for the design');
  await page.getByRole('button', { name: 'Start interview', exact: true }).click();
  await expect(page.getByText('Design a rate limiter.', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: /Browser tab Candidate Connect/ }).click();
  await expect(page.getByText('I would use Redis for a token bucket.')).toBeVisible();
  await expect(page.getByText('How would you handle a Redis outage?')).toBeVisible();
  await expect(page.getByText('1 of 5 covered')).toBeVisible();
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
  await page.goto('/app');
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
  await page.goto('/app');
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
  const chatThreads = [];
  let chatMessages = [];
  await page.route('**/api/interviews/round-a/chats**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() === 'GET' && path.endsWith('/chats')) {
      return route.fulfill({ json: { threads: chatThreads } });
    }
    if (request.method() === 'POST' && path.endsWith('/chats')) {
      const thread = {
        id: 'thread-1', title: 'What did the candidate decide about pricing?', updatedAt: new Date().toISOString(),
        preview: '', messageCount: 0, messages: [],
      };
      chatThreads.splice(0, chatThreads.length, thread);
      return route.fulfill({ status: 201, json: { thread } });
    }
    if (request.method() === 'PUT' && path.includes('/chats/thread-1')) {
      chatMessages = request.postDataJSON().messages;
      chatThreads[0] = {
        ...chatThreads[0],
        messageCount: chatMessages.length,
        preview: chatMessages.at(-1)?.text ?? '',
        updatedAt: new Date().toISOString(),
        messages: chatMessages,
      };
      return route.fulfill({ json: { thread: chatThreads[0] } });
    }
    if (request.method() === 'GET' && path.includes('/chats/thread-1')) {
      return route.fulfill({ json: { thread: { ...chatThreads[0], messages: chatMessages } } });
    }
    return route.fallback();
  });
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
  await page.goto('/app');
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

test('candidate report page lists saved interviews and export affordance', async ({ page }) => {
  const saved = {
    id: 'round-b', name: 'Avery Park', role: 'Engineer', question: 'Design caching.', elapsed: 50,
    entries: [
      { id: 'm1', source: 'mic', text: 'Walk me through your cache.', time: 5 },
      { id: 'c1', source: 'tab', text: 'I would add a TTL and eviction policy.', time: 14 },
    ],
    pins: [], evidence: {}, overrides: {}, followup: null,
    report: {
      summary: 'Solid baseline answer with room to go deeper on invalidation.',
      overallScore: 71,
      recommendation: 'lean_hire',
      rubricAssessment: [
        { criterionId: 'architecture', group: 'System design', label: 'Defines components and data flow', status: 'partial', score: 13, evidence: 'TTL and eviction policy', entryId: 'c1', notes: 'Mentioned basics.' },
        { criterionId: 'tradeoffs', group: 'System design', label: 'Explains trade-offs and failure modes', status: 'not_observed', score: 5, evidence: '', entryId: null, notes: 'Not covered.' },
        { criterionId: 'complexity', group: 'Data structures & algorithms', label: 'Chooses appropriate structures and explains complexity', status: 'not_observed', score: 4, evidence: '', entryId: null, notes: '' },
        { criterionId: 'edge-cases', group: 'Data structures & algorithms', label: 'Identifies edge cases', status: 'not_observed', score: 4, evidence: '', entryId: null, notes: '' },
        { criterionId: 'clarifies', group: 'Communication', label: 'Clarifies requirements and assumptions', status: 'not_observed', score: 6, evidence: '', entryId: null, notes: '' },
        { criterionId: 'explains', group: 'Communication', label: 'Explains reasoning clearly', status: 'partial', score: 12, evidence: 'TTL and eviction policy', entryId: 'c1', notes: '' },
      ],
      coverage: { askedAndAnswered: ['Eviction'], askedButMissing: ['Invalidation triggers'], addressedWithoutPrompt: [], gaps: ['Hot key handling'] },
      strengths: ['Concise opening'],
      concerns: ['Limited depth'],
      highlights: [],
      nextSteps: ['Probe cache stampede mitigation'],
      generatedAt: new Date().toISOString(),
    },
  };
  await page.route('/api/auth/me', route => route.fulfill({ json: { user: { id: 'user1', name: 'Interviewer', email: 'owner@example.com' } } }));
  await page.route('/api/interviews', route => route.fulfill({ json: { interviews: [saved] } }));
  await page.goto('/app');
  await page.getByRole('button', { name: 'Candidate report' }).click();
  await expect(page.getByRole('heading', { name: 'Candidate report' })).toBeVisible();
  await page.getByLabel('Interview for report').selectOption('round-b');
  await expect(page.getByText('Solid baseline answer with room to go deeper on invalidation.')).toBeVisible();
  await expect(page.getByText('71')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Download report PDF' })).toBeEnabled();
  await page.getByRole('button', { name: 'Export Markdown' }).click();
});
