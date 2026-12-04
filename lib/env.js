export function getGeminiKey() {
  return process.env.GEMINI_API_KEY?.trim() || '';
}

export function cookieSecure() {
  return process.env.COOKIE_SECURE === 'true' || Boolean(process.env.VERCEL);
}

export function getSessionSecret() {
  const secret = process.env.SESSION_SECRET?.trim();
  if (secret) return secret;
  if (process.env.NODE_ENV === 'production' || process.env.VERCEL) {
    throw new Error('Set SESSION_SECRET in the environment before deploying.');
  }
  return 'hirelens-local-dev-secret';
}