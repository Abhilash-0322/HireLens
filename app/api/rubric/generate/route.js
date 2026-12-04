import { generateRubric } from '../../../../server/handlers.js';
import { resultResponse, withUser } from '../../../../lib/route-session.js';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  return withUser(request, async () => {
    const body = await request.json();
    return resultResponse(await generateRubric(body));
  });
}