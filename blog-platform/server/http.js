class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function sendJson(res, status, data, headers = {}) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
  res.end(JSON.stringify(data));
}

async function readJson(req, limit = 200_000) {
  // Requiring JSON also blocks cross-site HTML form submissions.
  if (!(req.headers['content-type'] || '').startsWith('application/json')) {
    throw new HttpError(415, 'Content-Type must be application/json');
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new HttpError(413, 'Request body is too large');
    chunks.push(chunk);
  }
  let body;
  try {
    body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'Invalid JSON');
  }
  if (!body || typeof body !== 'object') throw new HttpError(400, 'Invalid JSON');
  return body;
}

function text(value, name, min, max) {
  const clean = typeof value === 'string' ? value.trim() : '';
  if (clean.length < min || clean.length > max) {
    throw new HttpError(400, `${name} must be ${min} to ${max} characters`);
  }
  return clean;
}

// Allows `max` calls per address in each time window.
function limiter(max, windowMs) {
  const seen = new Map();
  return (req) => {
    const key = req.socket.remoteAddress;
    const now = Date.now();
    let entry = seen.get(key);
    if (!entry || entry.resetAt <= now) entry = { count: 0, resetAt: now + windowMs };
    entry.count += 1;
    seen.set(key, entry);
    if (entry.count > max) throw new HttpError(429, 'Too many requests. Try again later');
  };
}

function email(value) {
  const clean = text(value, 'Email', 5, 100).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) throw new HttpError(400, 'Enter a valid email');
  return clean;
}

module.exports = { HttpError, sendJson, readJson, text, limiter, email };
