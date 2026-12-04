import { NextResponse } from 'next/server';

export function apiJson(body, status = 200, headers = {}) {
  return NextResponse.json(body, { status, headers });
}

export function apiFromResult(result) {
  const body = result.body ?? (result.user ? { user: result.user } : { ok: true });
  const response = NextResponse.json(body, { status: result.status });
  if (result.setCookie) response.headers.append('Set-Cookie', result.setCookie);
  return response;
}