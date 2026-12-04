import { createAuthentication } from '../server/auth.js';
import { cookieSecure, getSessionSecret } from './env.js';

let authentication;

export function getAuth() {
  if (!authentication) {
    authentication = createAuthentication(getSessionSecret(), cookieSecure());
  }
  return authentication;
}

export async function getUserFromRequest(request) {
  return getAuth().authenticatedUserFromCookieHeader(request.headers.get('cookie') || '');
}

export async function requireUser(request) {
  const user = await getUserFromRequest(request);
  if (!user) return { error: { status: 401, body: { error: 'Sign in to access your interviews.' } } };
  return { user };
}