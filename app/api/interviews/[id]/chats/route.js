import { createChatThread, listChatThreads } from '../../../../../server/handlers.js';
import { resultResponse, withUser } from '../../../../../lib/route-session.js';

export const dynamic = 'force-dynamic';

export async function GET(request, context) {
  const { id } = await context.params;
  return withUser(request, async user => resultResponse(await listChatThreads(user, id)));
}

export async function POST(request, context) {
  const { id } = await context.params;
  return withUser(request, async user => {
    const body = await request.json().catch(() => ({}));
    return resultResponse(await createChatThread(user, id, body));
  });
}