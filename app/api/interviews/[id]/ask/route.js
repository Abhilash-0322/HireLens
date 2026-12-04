import { runInterviewAsk } from '../../../../../server/handlers.js';
import { withUser } from '../../../../../lib/route-session.js';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

export async function POST(request, context) {
  const { id } = await context.params;
  return withUser(request, async user => {
    const body = await request.json();
    const encoder = new TextEncoder();
    const abort = new AbortController();
    request.signal.addEventListener('abort', () => abort.abort(), { once: true });
    const stream = new ReadableStream({
      async start(controller) {
        const send = event => controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        const result = await runInterviewAsk(user, id, body, send, abort.signal);
        if (result.body?.error && !result.stream) {
          send({ type: 'error', error: result.body.error });
        }
        controller.close();
      },
    });
    return new Response(stream, {
      status: 200,
      headers: {
        'content-type': 'application/x-ndjson; charset=utf-8',
        'cache-control': 'no-cache, no-transform',
        'x-accel-buffering': 'no',
      },
    });
  });
}