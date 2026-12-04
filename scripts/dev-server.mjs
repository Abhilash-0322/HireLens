/**
 * Next.js dev server with live transcription WebSocket on a path outside App Router.
 * Upgrades must happen synchronously; /api/transcribe in the app dir conflicts with Next's upgrade handler.
 */
import { createServer } from 'node:http';
import { parse } from 'node:url';
import next from 'next';
import { WebSocketServer } from 'ws';
import { getAuth } from '../lib/auth.js';
import { getGeminiKey } from '../lib/env.js';
import { ensureDatabase } from '../lib/db.js';
import { attachTranscribeSocket } from '../lib/transcribe-route.js';

const DEV_TRANSCRIBE_PATH = process.env.HIRELENS_DEV_TRANSCRIBE_PATH || '/hirelens-ws/transcribe';

const port = Number(process.env.PORT || 3000);
const hostname = process.env.HOSTNAME || 'localhost';
const dev = process.env.NODE_ENV !== 'production';
const app = next({ dev, hostname, port });
const handle = app.getRequestHandler();

await app.prepare();

const wss = new WebSocketServer({ noServer: true, maxPayload: 6400 });

const server = createServer((req, res) => {
  handle(req, res, parse(req.url, true));
});

function onTranscribeConnection(ws, req) {
  void (async () => {
    try {
      await ensureDatabase();
      const user = await getAuth().authenticatedUserFromCookieHeader(req.headers.cookie || '');
      if (!user) {
        ws.close(4401, 'Sign in to start transcription.');
        return;
      }
      attachTranscribeSocket(ws, getGeminiKey());
    } catch (error) {
      console.error('[transcribe]', error);
      ws.close(1011, 'Transcription server error.');
    }
  })();
}

server.prependListener('upgrade', (req, socket, head) => {
  const pathname = parse(req.url ?? '').pathname;
  if (pathname !== DEV_TRANSCRIBE_PATH) return;

  wss.handleUpgrade(req, socket, head, (ws) => {
    onTranscribeConnection(ws, req);
  });
});

server.listen(port, () => {
  console.log(`> HireLens dev http://${hostname}:${port}`);
  console.log(`> Live transcription WebSocket ${DEV_TRANSCRIBE_PATH}`);
});