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

  async function register(req, res) {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!name || name.length > 80 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254
      || password.length < 10 || password.length > 256) {
      return res.status(400).json({ error: 'Use a name, valid email, and password with at least 10 characters.' });
    }
    try {
      const account = await Account.create({ name, email, passwordHash: await hashPassword(password) });
      res.setHeader('Set-Cookie', cookie(sign({ id: String(account._id), exp: Date.now() + lifetime })));
      return res.status(201).json({ user: { id: String(account._id), name: account.name, email: account.email } });
    } catch (error) {
      if (error.code === 11000) return res.status(409).json({ error: 'An account with that email already exists.' });
      throw error;
    }
  }

  async function login(req, res) {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const account = await Account.findOne({ email }).select('+passwordHash');
    if (!account || !(await verifyPassword(password, account.passwordHash))) {
      return res.status(401).json({ error: 'Email or password is incorrect.' });
    }
    res.setHeader('Set-Cookie', cookie(sign({ id: String(account._id), exp: Date.now() + lifetime })));
    return res.json({ user: { id: String(account._id), name: account.name, email: account.email } });
  }

  async function authenticatedUser(req) {
    const token = (req.headers.cookie || '').split(';').map(part => part.trim())
      .find(part => part.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
    const payload = unsign(token);
    if (!payload) return null;
    return Account.findById(payload.id).select('name email');
  }

  async function session(req, res, next) {
    const account = await authenticatedUser(req);
    if (!account) return res.status(401).json({ error: 'Sign in to access your interviews.' });
    req.user = account;
    return next();
  }

  function logout(_req, res) {
    res.setHeader('Set-Cookie', cookie('', 0));
    return res.json({ ok: true });
  }

  return { register, login, session, logout, authenticatedUser };
}
