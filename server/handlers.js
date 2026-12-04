import { randomBytes } from 'node:crypto';
import { analyzeInterview, generateInterviewReport, generateInterviewRubric, streamInterviewAnswer } from './gemini.js';
import { threadTitleFromMessages, toThreadDetail, toThreadSummary, validChatMessages } from './chat.js';
import { ChatThread, Interview } from './database.js';
import { buildInterviewAskContext, transcriptEvidence } from './retrieval.js';
import { refreshStoredReport, validReport } from '../src/lib/report.js';
import { rubric, validRubric } from '../src/interview.js';
import { getGeminiKey } from '../lib/env.js';
import { plainObject, toInterview, validEntry, validPin } from './interview-api.js';

async function interviewOwned(ownerId, interviewId) {
  return Interview.exists({ owner: ownerId, interviewId });
}

export function statusPayload() {
  return {
    configured: Boolean(getGeminiKey()),
    database: true,
    transcribeTransport: process.env.VERCEL ? 'vercel-websocket' : 'dev-server',
  };
}

export async function listInterviews(user) {
  const interviews = await Interview.find({ owner: user._id }).sort({ updatedAt: -1 }).limit(50).lean();
  return { status: 200, body: { interviews: interviews.map(toInterview) } };
}

export async function saveInterview(user, interviewId, body) {
  const {
    name, role, question, rubric: interviewRubric, elapsed, entries, pins, evidence, overrides, followup, report,
  } = body ?? {};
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
    return { status: 400, body: { error: 'Invalid interview scorecard.' } };
  }
  const update = {
    name, role, question, rubric: criteria, elapsed, entries, pins, evidence, overrides, followup,
    owner: user._id, interviewId,
  };
  if (report !== undefined) {
    update.report = report === null ? null : refreshStoredReport(report, criteria, entries, evidence, overrides);
    update.reportGeneratedAt = report?.generatedAt ? new Date(report.generatedAt) : null;
  }
  const interview = await Interview.findOneAndUpdate({ owner: user._id, interviewId }, { $set: update }, {
    upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true,
  });
  return { status: 200, body: { interview: toInterview(interview.toObject()) } };
}

export async function deleteInterview(user, interviewId) {
  await Interview.deleteOne({ owner: user._id, interviewId });
  return { status: 200, body: { ok: true } };
}

export async function listChatThreads(user, interviewId) {
  if (!await interviewOwned(user._id, interviewId)) return { status: 404, body: { error: 'Interview not found.' } };
  const threads = await ChatThread.find({ owner: user._id, interviewId }).sort({ updatedAt: -1 }).limit(40).lean();
  return { status: 200, body: { threads: threads.map(toThreadSummary) } };
}

export async function createChatThread(user, interviewId, body) {
  if (!await interviewOwned(user._id, interviewId)) return { status: 404, body: { error: 'Interview not found.' } };
  const count = await ChatThread.countDocuments({ owner: user._id, interviewId });
  if (count >= 40) return { status: 400, body: { error: 'This interview already has 40 saved chats. Delete an old thread to start another.' } };
  const title = typeof body?.title === 'string' ? body.title.trim().slice(0, 120) : '';
  const thread = await ChatThread.create({
    owner: user._id, interviewId, threadId: randomBytes(16).toString('hex'), title, messages: [],
  });
  return { status: 201, body: { thread: toThreadDetail(thread.toObject()) } };
}

export async function getChatThread(user, interviewId, threadId) {
  const thread = await ChatThread.findOne({ owner: user._id, interviewId, threadId }).lean();
  if (!thread) return { status: 404, body: { error: 'Chat not found.' } };
  return { status: 200, body: { thread: toThreadDetail(thread) } };
}

export async function updateChatThread(user, interviewId, threadId, body) {
  const { messages, title } = body ?? {};
  if (!validChatMessages(messages)) return { status: 400, body: { error: 'Invalid chat messages.' } };
  const nextTitle = title === undefined ? undefined : (typeof title === 'string' ? title.trim().slice(0, 120) : '');
  const thread = await ChatThread.findOne({ owner: user._id, interviewId, threadId });
  if (!thread) return { status: 404, body: { error: 'Chat not found.' } };
  thread.messages = messages;
  if (nextTitle !== undefined) thread.title = nextTitle;
  else if (!thread.title) thread.title = threadTitleFromMessages(messages);
  await thread.save();
  return { status: 200, body: { thread: toThreadDetail(thread.toObject()) } };
}

export async function deleteChatThread(user, interviewId, threadId) {
  const result = await ChatThread.deleteOne({ owner: user._id, interviewId, threadId });
  if (!result.deletedCount) return { status: 404, body: { error: 'Chat not found.' } };
  return { status: 200, body: { ok: true } };
}

export async function analyzeLive(body) {
  const key = getGeminiKey();
  if (!key) return { status: 503, body: { error: 'Set GEMINI_API_KEY to enable live analysis.' } };
  const { question, entries, rubric: interviewRubric } = body ?? {};
  const criteria = interviewRubric === undefined ? rubric : interviewRubric;
  if (typeof question !== 'string' || question.length > 1000 || !Array.isArray(entries)
      || !validRubric(criteria)
      || entries.length > 40 || !entries.every(e => e && ['mic', 'tab'].includes(e.source)
      && typeof e.id === 'string' && typeof e.text === 'string' && e.text.length <= 4000)) {
    return { status: 400, body: { error: 'Invalid interview context.' } };
  }
  if (!entries.some(entry => entry.source === 'tab')) return { status: 200, body: { evidence: {}, followup: null } };
  try {
    return { status: 200, body: await analyzeInterview(key, question, entries, criteria) };
  } catch (error) {
    const message = /^Gemini analysis returned HTTP \d+\.$/.test(error.message)
      ? error.message : 'Gemini analysis is unavailable. You can retry from the suggestions panel.';
    return { status: 502, body: { error: message } };
  }
}

export async function generateReportPayload(body) {
  const key = getGeminiKey();
  if (!key) return { status: 503, body: { error: 'Set GEMINI_API_KEY to generate candidate reports.' } };
  const payload = body ?? {};
  const criteria = payload.rubric === undefined ? rubric : payload.rubric;
  if (typeof payload.name !== 'string' || !payload.name.trim() || payload.name.length > 80
      || typeof payload.role !== 'string' || payload.role.length > 100
      || typeof payload.question !== 'string' || !payload.question.trim() || payload.question.length > 1000
      || !validRubric(criteria) || !Number.isFinite(payload.elapsed) || payload.elapsed < 0
      || !Array.isArray(payload.entries) || payload.entries.length > 500 || !payload.entries.every(validEntry)
      || !Array.isArray(payload.pins) || payload.pins.length > 500 || !payload.pins.every(validPin)
      || !plainObject(payload.evidence) || !plainObject(payload.overrides)) {
    return { status: 400, body: { error: 'Invalid interview context for report generation.' } };
  }
  if (!payload.entries.some(entry => entry.source === 'tab')) {
    return { status: 400, body: { error: 'Add candidate transcript segments before generating a report.' } };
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
    return { status: 200, body: { report } };
  } catch (error) {
    const message = /^Gemini report returned HTTP \d+\.$/.test(error.message)
      ? error.message : error.message === 'Gemini returned an invalid evaluation report.'
        ? error.message : 'Gemini could not generate a report. Try again.';
    return { status: 502, body: { error: message } };
  }
}

export async function generateSavedReport(user, interviewId) {
  const key = getGeminiKey();
  if (!key) return { status: 503, body: { error: 'Set GEMINI_API_KEY to generate candidate reports.' } };
  const interview = await Interview.findOne({ owner: user._id, interviewId }).lean();
  if (!interview) return { status: 404, body: { error: 'Interview not found.' } };
  const saved = toInterview(interview);
  if (!saved.entries.some(entry => entry.source === 'tab')) {
    return { status: 400, body: { error: 'Add candidate transcript segments before generating a report.' } };
  }
  try {
    const report = await generateInterviewReport(key, saved);
    await Interview.updateOne({ owner: user._id, interviewId }, {
      $set: { report, reportGeneratedAt: new Date(report.generatedAt) },
    });
    return { status: 200, body: { report } };
  } catch (error) {
    const message = /^Gemini report returned HTTP \d+\.$/.test(error.message)
      ? error.message : error.message === 'Gemini returned an invalid evaluation report.'
        ? error.message : 'Gemini could not generate a report. Try again.';
    return { status: 502, body: { error: message } };
  }
}

export async function generateRubric(body) {
  const key = getGeminiKey();
  if (!key) return { status: 503, body: { error: 'Set GEMINI_API_KEY to generate a rubric with AI.' } };
  const { role, question, focus = '' } = body ?? {};
  if (typeof role !== 'string' || !role.trim() || role.length > 100
      || typeof question !== 'string' || !question.trim() || question.length > 1000
      || typeof focus !== 'string' || focus.length > 500) {
    return { status: 400, body: { error: 'Add a role and interview question before generating a rubric.' } };
  }
  try {
    return { status: 200, body: { rubric: await generateInterviewRubric(key, role.trim(), question.trim(), focus.trim()) } };
  } catch (error) {
    const message = /^Gemini rubric returned HTTP \d+\.$/.test(error.message)
      ? error.message : 'Gemini could not generate a rubric. Try again.';
    return { status: 502, body: { error: message } };
  }
}

export async function runInterviewAsk(user, interviewId, body, onEvent, signal) {
  const key = getGeminiKey();
  if (!key) return { status: 503, body: { error: 'Set GEMINI_API_KEY to ask questions about past interviews.' } };
  const question = typeof body?.question === 'string' ? body.question.trim() : '';
  if (!question || question.length > 500) return { status: 400, body: { error: 'Enter a question up to 500 characters.' } };
  const history = body?.history ?? [];
  if (!Array.isArray(history) || history.length > 12 || !history.every(message => message
      && ['user', 'model'].includes(message.role) && typeof message.text === 'string' && message.text.length <= 2000)
      || history.reduce((length, message) => length + message.text.length, 0) > 12_000) {
    return { status: 400, body: { error: 'Conversation context is too long. Start a new chat to continue.' } };
  }
  const interview = await Interview.findOne({ owner: user._id, interviewId }).lean();
  if (!interview) return { status: 404, body: { error: 'Interview not found.' } };
  const saved = toInterview(interview);
  const evidence = transcriptEvidence([saved]);
  const transcript = saved.entries.map(entry => ({
    id: `${saved.id}:${entry.id}`,
    speaker: entry.source === 'tab' ? 'Candidate' : 'Interviewer',
    text: entry.text,
    time: entry.time,
  }));
  if (!transcript.length) {
    onEvent({ type: 'done', answer: 'This interview has no saved transcript yet.', citations: [] });
    return { status: 200, stream: true };
  }
  try {
    const result = await streamInterviewAnswer(
      key, question, evidence, transcript, history,
      text => onEvent({ type: 'delta', text }),
      signal,
      buildInterviewAskContext(saved),
    );
    onEvent({ type: 'done', ...result });
    return { status: 200, stream: true };
  } catch (error) {
    const message = /^Gemini answer returned HTTP \d+\.$/.test(error.message)
      ? error.message : 'Gemini could not finish this answer. Try again.';
    onEvent({ type: 'error', error: message });
    return { status: 200, stream: true };
  }
}