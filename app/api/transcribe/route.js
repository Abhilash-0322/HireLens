import { connection } from 'next/server';
import { upgradeWebSocket } from '@vercel/functions';
import { getGeminiKey } from '../../../lib/env.js';
import { getUserFromRequest } from '../../../lib/auth.js';
import { ensureDatabase } from '../../../lib/db.js';
import { bindTranscribeSocket } from '../../../server/transcribe-connection.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

export async function GET(request) {
  await connection();
  await ensureDatabase();
  const user = await getUserFromRequest(request);
  if (!user) return new Response('Sign in to start transcription.', { status: 401 });
  const key = getGeminiKey();
  return upgradeWebSocket((ws) => {
    bindTranscribeSocket(ws, key);
  }, { maxPayload: 6400 });
}