import { generateSavedReport } from '../../../../../../server/handlers.js';
import { resultResponse, withUser } from '../../../../../../lib/route-session.js';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

export async function POST(request, context) {
  const { id } = await context.params;
  return withUser(request, async user => resultResponse(await generateSavedReport(user, id)));
}