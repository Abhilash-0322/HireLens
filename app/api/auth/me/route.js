import { meResponse } from '../../../../lib/route-session.js';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  return meResponse(request);
}