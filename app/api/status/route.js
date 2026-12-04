import { statusPayload } from '../../../server/handlers.js';
import { withDatabase } from '../../../lib/route-session.js';
import { apiJson } from '../../../lib/next-http.js';

export const dynamic = 'force-dynamic';

export async function GET() {
  await withDatabase();
  return apiJson(statusPayload());
}