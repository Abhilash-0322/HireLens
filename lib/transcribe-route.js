import { getGeminiKey } from './env.js';
import { getUserFromRequest } from './auth.js';
import { ensureDatabase } from './db.js';
import { bindTranscribeSocket } from '../server/transcribe-connection.js';

export async function authorizeTranscribeRequest(request) {
  await ensureDatabase();
  const user = await getUserFromRequest(request);
  if (!user) {
    return {
      error: new Response('Sign in to start transcription.', {
        status: 401,
        headers: { 'content-type': 'text/plain; charset=utf-8' },
      }),
    };
  }
  return { key: getGeminiKey(), user };
}

export function attachTranscribeSocket(ws, key) {
  bindTranscribeSocket(ws, key);
}