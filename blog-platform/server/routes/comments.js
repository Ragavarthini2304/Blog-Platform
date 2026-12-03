const { currentUser, requireUser } = require('../auth');
const { HttpError, sendJson, readJson, text, limiter } = require('../http');

const SELECT = `SELECT c.*, p.title AS post_title, p.user_id AS post_owner FROM comments c JOIN posts p ON p.id = c.post_id`;

module.exports = (db) => {
  const limit = limiter(20, 10 * 60 * 1000);
  const visiblePost = (id, user) => {
    const post = db.prepare('SELECT * FROM posts WHERE id = ?').get(Number(id));
    if (!post || (!post.published && post.user_id !== user?.id)) throw new HttpError(404, 'Blog not found');
    return post;
  };
  const findComment = (id) => {
    const comment = db.prepare(`${SELECT} WHERE c.id = ?`).get(Number(id));
    if (!comment) throw new HttpError(404, 'Comment not found');
    return comment;
  };

  return [
    ['GET', /^\/api\/posts\/(\d+)\/comments$/, async (req, res, [postId]) => {
      visiblePost(postId, currentUser(db, req));
      sendJson(res, 200, { comments: db.prepare(`${SELECT} WHERE c.post_id = ? AND c.approved = 1 ORDER BY c.id`).all(Number(postId)) });
    }],

    // Anyone can comment. It stays hidden until the blog's author approves it.
    ['POST', /^\/api\/posts\/(\d+)\/comments$/, async (req, res, [postId]) => {
      limit(req);
      const input = await readJson(req);
      const user = currentUser(db, req);
      const post = visiblePost(postId, user);
      const name = user ? user.username : text(input.name, 'Name', 2, 50);
      const body = text(input.body, 'Comment', 1, 2000);
      const approved = user && user.id === post.user_id ? 1 : 0;
      const result = db.prepare('INSERT INTO comments (post_id, user_id, name, body, approved) VALUES (?, ?, ?, ?, ?)')
        .run(post.id, user ? user.id : null, name, body, approved);
      sendJson(res, 201, { comment: findComment(result.lastInsertRowid) });
    }],

    ['PATCH', /^\/api\/comments\/(\d+)$/, async (req, res, [id]) => {
      const user = requireUser(db, req);
      const input = await readJson(req);
      if (findComment(id).post_owner !== user.id) throw new HttpError(403, 'Only the blog author can approve comments');
      db.prepare('UPDATE comments SET approved = ? WHERE id = ?').run(input.approved ? 1 : 0, Number(id));
      sendJson(res, 200, { comment: findComment(id) });
    }],

    ['DELETE', /^\/api\/comments\/(\d+)$/, async (req, res, [id]) => {
      const user = requireUser(db, req);
      const comment = findComment(id);
      if (comment.post_owner !== user.id && comment.user_id !== user.id) throw new HttpError(403, 'You cannot delete this comment');
      db.prepare('DELETE FROM comments WHERE id = ?').run(comment.id);
      sendJson(res, 200, { ok: true });
    }],

    ['GET', /^\/api\/admin\/comments$/, async (req, res, params, url) => {
      const user = requireUser(db, req);
      const approved = url.searchParams.get('approved') === '1' ? 1 : 0;
      sendJson(res, 200, { comments: db.prepare(`${SELECT} WHERE p.user_id = ? AND c.approved = ? ORDER BY c.id DESC`).all(user.id, approved) });
    }],
  ];
};
