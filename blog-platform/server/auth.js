const crypto = require('node:crypto');
const { promisify } = require('node:util');
const { HttpError } = require('./http');

const scrypt = promisify(crypto.scrypt);
const WEEK = 7 * 24 * 60 * 60;
const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');

async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = await scrypt(password, salt, 64);
  return `${salt}:${hash.toString('hex')}`;
}

async function verifyPassword(password, stored) {
  const [salt, hash] = stored.split(':');
  const candidate = await scrypt(password, salt, 64);
  return crypto.timingSafeEqual(candidate, Buffer.from(hash, 'hex'));
}

function readToken(req) {
  const match = /(?:^|;\s*)session=([a-f0-9]{64})/.exec(req.headers.cookie || '');
  return match ? match[1] : null;
}

function cookie(value, maxAge) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  return `session=${value}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${maxAge}${secure}`;
}

function startSession(db, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const now = Math.floor(Date.now() / 1000);
  db.prepare('DELETE FROM sessions WHERE expires_at <= ?').run(now);
  db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').run(sha256(token), userId, now + WEEK);
  return cookie(token, WEEK);
}

function endSession(db, req) {
  const token = readToken(req);
  if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(sha256(token));
  return cookie('', 0);
}

function currentUser(db, req) {
  const token = readToken(req);
  if (!token) return null;
  return db.prepare(`SELECT u.id, u.username, u.email FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ? AND s.expires_at > ?`).get(sha256(token), Math.floor(Date.now() / 1000)) || null;
}

function requireUser(db, req) {
  const user = currentUser(db, req);
  if (!user) throw new HttpError(401, 'Please log in first');
  return user;
}

module.exports = { hashPassword, verifyPassword, startSession, endSession, currentUser, requireUser };
