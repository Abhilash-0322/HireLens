import { connection } from 'next/server';
import { upgradeWebSocket } from '@vercel/functions';
import { authorizeTranscribeRequest, attachTranscribeSocket } from '../../../lib/transcribe-route.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 300;

export async function GET(request) {
  await connection();
  const auth = await authorizeTranscribeRequest(request);
  if (auth.error) return auth.error;
  try {
    return await upgradeWebSocket((ws) => {
      attachTranscribeSocket(ws, auth.key);
    }, { maxPayload: 6400 });
  } catch (error) {
    const detail = error instanceof Error ? error.message : 'WebSocket upgrade failed';
    return Response.json({
      error: detail,
      hint: 'Locally use npm run dev (custom server) or npm run dev:vercel. On Vercel enable Fluid compute and redeploy.',
    }, { status: 426 });
  }
}