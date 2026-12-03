const auth = require('../auth');
const { HttpError, sendJson, readJson, text } = require('../http');

module.exports = (db) => {
  const failures = new Map(); // address -> { count, resetAt }

  return [
    ['POST', /^\/api\/auth\/register$/, async (req, res) => {
      const body = await readJson(req);
      const username = text(body.username, 'Username', 3, 30);
      if (!/^\w+$/.test(username)) throw new HttpError(400, 'Username can use letters, numbers and _ only');
      const email = text(body.email, 'Email', 5, 100).toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'Enter a valid email');
      if (typeof body.password !== 'string' || body.password.length < 8 || body.password.length > 100) {
        throw new HttpError(400, 'Password must be 8 to 100 characters');
      }
      const hash = await auth.hashPassword(body.password);
      let result;
      try {
        result = db.prepare('INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)').run(username, email, hash);
      } catch (error) {
        if (/UNIQUE/.test(error.message)) throw new HttpError(409, 'Username or email is already registered');
        throw error;
      }
      const id = Number(result.lastInsertRowid);
      sendJson(res, 201, { user: { id, username, email } }, { 'Set-Cookie': auth.startSession(db, id) });
    }],

    ['POST', /^\/api\/auth\/login$/, async (req, res) => {
      const body = await readJson(req);
      const email = text(body.email, 'Email', 1, 100).toLowerCase();
      // Per address and email, so one visitor's mistakes don't lock everyone out behind a host's proxy.
      const key = `${req.socket.remoteAddress} ${email}`;
      const now = Date.now();
      let entry = failures.get(key);
      if (!entry || entry.resetAt <= now) entry = { count: 0, resetAt: now + 15 * 60 * 1000 };
      if (entry.count >= 10) throw new HttpError(429, 'Too many failed attempts. Try again later');
      const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
      const ok = user && typeof body.password === 'string' && await auth.verifyPassword(body.password, user.password_hash);
      if (!ok) {
        entry.count += 1;
        failures.set(key, entry);
        throw new HttpError(401, 'Wrong email or password');
      }
      failures.delete(key);
      sendJson(res, 200, { user: { id: user.id, username: user.username, email: user.email } },
        { 'Set-Cookie': auth.startSession(db, user.id) });
    }],

    ['POST', /^\/api\/auth\/logout$/, async (req, res) => {
      sendJson(res, 200, { ok: true }, { 'Set-Cookie': auth.endSession(db, req) });
    }],

    ['GET', /^\/api\/auth\/me$/, async (req, res) => {
      sendJson(res, 200, { user: auth.currentUser(db, req) });
    }],
  ];
};
