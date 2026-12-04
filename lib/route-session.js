import { ensureDatabase } from './db.js';
import { getUserFromRequest, requireUser } from './auth.js';
import { apiJson, apiFromResult } from './next-http.js';

export async function withDatabase() {
  await ensureDatabase();
}

export async function withUser(request, handler) {
  await ensureDatabase();
  const gate = await requireUser(request);
  if (gate.error) return apiJson(gate.error.body, gate.error.status);
  return handler(gate.user);
}

export async function meResponse(request) {
  await ensureDatabase();
  const user = await getUserFromRequest(request);
  if (!user) return apiJson({ error: 'Sign in first.' }, 401);
  return apiJson({ user: { id: String(user._id), name: user.name, email: user.email } });
}

export function resultResponse(result) {
  return apiJson(result.body, result.status);
}