const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { HttpError, sendJson } = require('./http');

const PUBLIC = path.join(__dirname, '..', 'public');
const FILES = {
  '/': ['index.html', 'text/html'],
  '/app.js': ['app.js', 'text/javascript'],
  '/admin.js': ['admin.js', 'text/javascript'],
  '/styles.css': ['styles.css', 'text/css'],
};

const IMAGE_TYPES = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

function createApp(db, options) {
  const routes = ['auth', 'posts', 'comments', 'extras'].flatMap((name) => require(`./routes/${name}`)(db, options));

  return http.createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'");
    try {
      const url = new URL(`http://localhost${req.url}`);
      for (const [method, pattern, handler] of routes) {
        const match = req.method === method && pattern.exec(url.pathname);
        if (match) return await handler(req, res, match.slice(1), url);
      }
      const upload = req.method === 'GET' && /^\/uploads\/([a-f0-9]{32}\.(jpg|png|webp))$/.exec(url.pathname);
      if (upload) {
        const location = path.join(options.uploadDir, upload[1]);
        if (!fs.existsSync(location)) throw new HttpError(404, 'Not found');
        res.writeHead(200, { 'Content-Type': IMAGE_TYPES[upload[2]] });
        return res.end(fs.readFileSync(location));
      }
      const file = req.method === 'GET' && Object.hasOwn(FILES, url.pathname) && FILES[url.pathname];
      if (!file) throw new HttpError(404, 'Not found');
      res.writeHead(200, { 'Content-Type': `${file[1]}; charset=utf-8` });
      res.end(fs.readFileSync(path.join(PUBLIC, file[0])));
    } catch (error) {
      if (!error.status) console.error(error);
      sendJson(res, error.status || 500, { error: error.status ? error.message : 'Something went wrong' });
    }
  });
}

module.exports = { createApp };
