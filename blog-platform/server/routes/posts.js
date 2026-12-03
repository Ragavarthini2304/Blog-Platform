const { currentUser, requireUser } = require('../auth');
const { HttpError, sendJson, readJson, text } = require('../http');
const { sanitize, plainText, saveImage, removeImage } = require('../content');

const CATEGORIES = ['Technology', 'Startup', 'Lifestyle', 'Finance'];
const SELECT = `SELECT p.*, u.username AS author FROM posts p JOIN users u ON u.id = p.user_id`;
const NOW = `strftime('%Y-%m-%dT%H:%M:%SZ','now')`;

module.exports = (db, { uploadDir }) => {
  const findPost = (id) => {
    const post = db.prepare(`${SELECT} WHERE p.id = ?`).get(Number(id));
    if (!post) throw new HttpError(404, 'Blog not found');
    return post;
  };
  const ownPost = (req, id) => {
    const user = requireUser(db, req);
    const post = findPost(id);
    if (post.user_id !== user.id) throw new HttpError(403, 'You can only change your own blogs');
    return post;
  };
  const summary = ({ content, ...post }) => ({ ...post, excerpt: plainText(content).slice(0, 110) });
  // The demo author's published blogs, shown read-only on every other account's dashboard.
  const defaultBlogs = (user) => db.prepare(`${SELECT} WHERE u.email = 'demo@example.com' AND p.published = 1 AND u.id != ?
    ORDER BY p.id DESC`).all(user.id).map(summary);
  const fields = (body) => {
    const title = text(body.title, 'Title', 3, 150);
    const subtitle = text(body.subtitle ?? '', 'Sub title', 0, 200);
    if (!CATEGORIES.includes(body.category)) throw new HttpError(400, 'Select a category');
    const content = sanitize(text(body.content, 'Description', 1, 40000));
    if (!plainText(content)) throw new HttpError(400, 'Description cannot be empty');
    return [title, subtitle, body.category, content, body.published ? 1 : 0];
  };

  return [
    ['GET', /^\/api\/posts$/, async (req, res, params, url) => {
      const page = Math.min(Math.max(parseInt(url.searchParams.get('page'), 10) || 1, 1), 100000);
      const search = (url.searchParams.get('search') || '').slice(0, 100).replace(/[\\%_]/g, '\\$&');
      const category = url.searchParams.get('category') || '';
      const where = `WHERE p.published = 1 AND (? = '' OR p.category = ?)
        AND (p.title LIKE ? ESCAPE '\\' OR p.subtitle LIKE ? ESCAPE '\\' OR p.content LIKE ? ESCAPE '\\')`;
      const like = `%${search}%`;
      const args = [category, category, like, like, like];
      const { total } = db.prepare(`SELECT COUNT(*) AS total FROM posts p ${where}`).get(...args);
      const posts = db.prepare(`${SELECT} ${where} ORDER BY p.id DESC LIMIT 8 OFFSET ?`).all(...args, (page - 1) * 8);
      sendJson(res, 200, { posts: posts.map(summary), page, pages: Math.max(Math.ceil(total / 8), 1), categories: CATEGORIES });
    }],

    ['POST', /^\/api\/posts$/, async (req, res) => {
      const user = requireUser(db, req);
      const body = await readJson(req, 3_000_000);
      const values = fields(body);
      const image = body.image ? saveImage(uploadDir, body.image) : null;
      const result = db.prepare('INSERT INTO posts (user_id, title, subtitle, category, content, published, image) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .run(user.id, ...values, image);
      sendJson(res, 201, { post: findPost(result.lastInsertRowid) });
    }],

    ['GET', /^\/api\/posts\/(\d+)$/, async (req, res, [id]) => {
      const post = findPost(id);
      if (!post.published && currentUser(db, req)?.id !== post.user_id) throw new HttpError(404, 'Blog not found');
      sendJson(res, 200, { post });
    }],

    ['PUT', /^\/api\/posts\/(\d+)$/, async (req, res, [id]) => {
      ownPost(req, id);
      const body = await readJson(req, 3_000_000);
      const values = fields(body);
      const image = body.image ? saveImage(uploadDir, body.image) : null;
      const old = findPost(id);
      db.prepare(`UPDATE posts SET title = ?, subtitle = ?, category = ?, content = ?, published = ?, image = ?,
        updated_at = ${NOW} WHERE id = ?`).run(...values, image || old.image, old.id);
      if (image) removeImage(uploadDir, old.image);
      sendJson(res, 200, { post: findPost(id) });
    }],

    ['PATCH', /^\/api\/posts\/(\d+)\/publish$/, async (req, res, [id]) => {
      ownPost(req, id);
      const body = await readJson(req);
      db.prepare('UPDATE posts SET published = ? WHERE id = ?').run(body.published ? 1 : 0, Number(id));
      sendJson(res, 200, { post: findPost(id) });
    }],

    ['DELETE', /^\/api\/posts\/(\d+)$/, async (req, res, [id]) => {
      const post = ownPost(req, id);
      db.prepare('DELETE FROM posts WHERE id = ?').run(post.id);
      removeImage(uploadDir, post.image);
      sendJson(res, 200, { ok: true });
    }],

    ['GET', /^\/api\/admin\/posts$/, async (req, res) => {
      const user = requireUser(db, req);
      const posts = db.prepare(`${SELECT} WHERE p.user_id = ? ORDER BY p.id DESC`).all(user.id).map(summary);
      sendJson(res, 200, { posts, defaults: defaultBlogs(user) });
    }],

    ['GET', /^\/api\/admin\/dashboard$/, async (req, res) => {
      const user = requireUser(db, req);
      const stats = db.prepare(`SELECT
        (SELECT COUNT(*) FROM posts WHERE user_id = ? AND published = 1) AS blogs,
        (SELECT COUNT(*) FROM comments c JOIN posts p ON p.id = c.post_id WHERE p.user_id = ?) AS comments,
        (SELECT COUNT(*) FROM posts WHERE user_id = ? AND published = 0) AS drafts`).get(user.id, user.id, user.id);
      const latest = db.prepare(`${SELECT} WHERE p.user_id = ? ORDER BY p.id DESC LIMIT 5`).all(user.id).map(summary);
      sendJson(res, 200, { stats, latest, defaults: defaultBlogs(user) });
    }],
  ];
};
