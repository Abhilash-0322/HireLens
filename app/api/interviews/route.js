import { listInterviews } from '../../../server/handlers.js';
import { resultResponse, withUser } from '../../../lib/route-session.js';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  return withUser(request, async user => resultResponse(await listInterviews(user)));
}