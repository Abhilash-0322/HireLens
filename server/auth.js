import { createHmac, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { Account } from './database.js';

const scrypt = promisify(scryptCallback);
const cookieName = 'hirelens_session';
const lifetime = 7 * 24 * 60 * 60 * 1000;

export function createAuthentication(secret, secureCookie = false) {
  function sign(payload) {
    const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const signature = createHmac('sha256', secret).update(encoded).digest('base64url');
    return encoded + '.' + signature;
  }

  function unsign(value) {
    if (!value || value.length > 2048) return null;
    const [encoded, signature] = value.split('.');
    if (!encoded || !signature) return null;
    const expected = createHmac('sha256', secret).update(encoded).digest();
    const supplied = Buffer.from(signature, 'base64url');
    if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return null;
    try {
      const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString());
      return payload.exp > Date.now() ? payload : null;
    } catch { return null; }
  }

  function cookie(value, maxAge = lifetime) {
    return `${cookieName}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(maxAge / 1000)}${secureCookie ? '; Secure' : ''}`;
  }

  async function hashPassword(password) {
    const salt = randomBytes(16).toString('hex');
    const hash = await scrypt(password, salt, 64);
    return `scrypt:${salt}:${hash.toString('hex')}`;
  }

  async function verifyPassword(password, stored) {
    const [, salt, hash] = (stored || '').split(':');
    if (!salt || !hash) return false;
    const actual = await scrypt(password, salt, 64);
    const expected = Buffer.from(hash, 'hex');
    return expected.length === actual.length && timingSafeEqual(actual, expected);
  }

  function accountResponse(account) {
    const token = sign({ id: String(account._id), exp: Date.now() + lifetime });
    return {
      status: 200,
      user: { id: String(account._id), name: account.name, email: account.email },
      setCookie: cookie(token),
    };
  }

  async function handleRegister(body) {
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body?.password === 'string' ? body.password : '';
    if (!name || name.length > 80 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254
      || password.length < 10 || password.length > 256) {
      return { status: 400, body: { error: 'Use a name, valid email, and password with at least 10 characters.' } };
    }
    try {
      const account = await Account.create({ name, email, passwordHash: await hashPassword(password) });
      return { ...accountResponse(account), status: 201 };
    } catch (error) {
      if (error.code === 11000) return { status: 409, body: { error: 'An account with that email already exists.' } };
      throw error;
    }
  }

  async function handleLogin(body) {
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    const password = typeof body?.password === 'string' ? body.password : '';
    const account = await Account.findOne({ email }).select('+passwordHash');
    if (!account || !(await verifyPassword(password, account.passwordHash))) {
      return { status: 401, body: { error: 'Email or password is incorrect.' } };
    }
    return accountResponse(account);
  }

  function handleLogout() {
    return { status: 200, body: { ok: true }, setCookie: cookie('', 0) };
  }

  async function authenticatedUserFromCookieHeader(cookieHeader = '') {
    const token = cookieHeader.split(';').map(part => part.trim())
      .find(part => part.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
    const payload = unsign(token);
    if (!payload) return null;
    return Account.findById(payload.id).select('name email');
  }

  return {
    handleRegister, handleLogin, handleLogout,
    authenticatedUserFromCookieHeader, cookieName, sign, cookie,
  };
}
