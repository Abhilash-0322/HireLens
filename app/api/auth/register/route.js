import { getAuth } from '../../../../lib/auth.js';
import { withDatabase } from '../../../../lib/route-session.js';
import { apiFromResult } from '../../../../lib/next-http.js';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  await withDatabase();
  const body = await request.json();
  return apiFromResult(await getAuth().handleRegister(body));
}