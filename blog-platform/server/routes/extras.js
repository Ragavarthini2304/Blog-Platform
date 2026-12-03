const { requireUser } = require('../auth');
const { sendJson, readJson, text, limiter, email } = require('../http');
const { generate } = require('../ai');

module.exports = (db) => {
  const subscribeLimit = limiter(10, 10 * 60 * 1000);
  const aiLimit = limiter(10, 10 * 60 * 1000);

  return [
    ['POST', /^\/api\/subscribe$/, async (req, res) => {
      subscribeLimit(req);
      db.prepare('INSERT OR IGNORE INTO subscribers (email) VALUES (?)').run(email((await readJson(req)).email));
      sendJson(res, 200, { ok: true });
    }],

    ['POST', /^\/api\/ai\/generate$/, async (req, res) => {
      requireUser(db, req);
      aiLimit(req);
      const body = await readJson(req);
      const title = text(body.title, 'Title', 3, 150);
      const subtitle = text(body.subtitle ?? '', 'Sub title', 0, 200);
      const category = text(body.category || 'General', 'Category', 1, 30);
      sendJson(res, 200, await generate(title, subtitle, category));
    }],
  ];
};
