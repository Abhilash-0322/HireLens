import { getAuth } from '../../../../lib/auth.js';
import { apiFromResult } from '../../../../lib/next-http.js';

export const dynamic = 'force-dynamic';

export async function POST() {
  return apiFromResult(getAuth().handleLogout());
}