import { deleteChatThread, getChatThread, updateChatThread } from '../../../../../../server/handlers.js';
import { resultResponse, withUser } from '../../../../../../lib/route-session.js';

export const dynamic = 'force-dynamic';

export async function GET(request, context) {
  const { id, threadId } = await context.params;
  return withUser(request, async user => resultResponse(await getChatThread(user, id, threadId)));
}

export async function PUT(request, context) {
  const { id, threadId } = await context.params;
  return withUser(request, async user => {
    const body = await request.json();
    return resultResponse(await updateChatThread(user, id, threadId, body));
  });
}

export async function DELETE(request, context) {
  const { id, threadId } = await context.params;
  return withUser(request, async user => resultResponse(await deleteChatThread(user, id, threadId)));
}