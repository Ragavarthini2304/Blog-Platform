const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { openDatabase } = require('../server/db');
const { createApp } = require('../server/app');
const { sanitize } = require('../server/content');

test('editor HTML is sanitised', () => {
  const dirty = '<h2 onclick="x()">Hi</h2><script>bad()</script><img src=x onerror=y><a href="javascript:z()">a</a><b>open';
  assert.equal(sanitize(dirty), '<h2>Hi</h2><a>a</a><b>open</b>');
  assert.match(sanitize('<a href="https://example.com">ok</a>'), /href="https:\/\/example\.com"/);
  assert.doesNotMatch(sanitize('<<script>script>alert(1)'), /<script/);
});

test('blogs, drafts, comment approval, images and dashboard', async (t) => {
  delete process.env.AI_API_KEY;
  const uploadDir = fs.mkdtempSync(path.join(os.tmpdir(), 'blog-'));
  const server = createApp(openDatabase(':memory:'), { uploadDir });
  await new Promise((resolve) => server.listen(0, resolve));
  t.after(() => { server.close(); fs.rmSync(uploadDir, { recursive: true, force: true }); });
  const origin = `http://localhost:${server.address().port}`;

  async function call(method, route, body, cookie) {
    const res = await fetch(`${origin}/api${route}`, {
      method,
      headers: { ...(body && { 'Content-Type': 'application/json' }), ...(cookie && { Cookie: cookie }) },
      body: body && JSON.stringify(body),
    });
    return { status: res.status, data: await res.json(), cookie: res.headers.get('set-cookie')?.split(';')[0] };
  }
  const account = (name) => ({ username: name, email: `${name}@example.com`, password: 'password123' });
  const alice = (await call('POST', '/auth/register', account('alice'))).cookie;
  const bob = (await call('POST', '/auth/register', account('bobby'))).cookie;
  assert.equal((await call('POST', '/auth/register', account('alice'))).status, 409);
  assert.equal((await call('POST', '/auth/login', { email: 'alice@example.com', password: 'wrong-pass' })).status, 401);
  assert.equal((await call('POST', '/auth/login', account('alice'))).status, 200);

  const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const draft = { title: 'First blog', subtitle: 'Sub', category: 'Technology', content: '<p>Hello</p>', published: false };
  assert.equal((await call('POST', '/posts', draft)).status, 401);
  assert.equal((await call('POST', '/posts', { ...draft, image: 'data:image/png;base64,aGVsbG8=' }, alice)).status, 400);
  const { data, status } = await call('POST', '/posts', { ...draft, image: png }, alice);
  assert.equal(status, 201);
  const url = `/posts/${data.post.id}`;
  assert.equal((await fetch(origin + data.post.image)).headers.get('content-type'), 'image/png');

  assert.equal((await call('GET', url)).status, 404);
  assert.equal((await call('GET', '/posts')).data.posts.length, 0);
  assert.equal((await call('PUT', url, draft, bob)).status, 403);
  assert.equal((await call('PATCH', `${url}/publish`, { published: true }, bob)).status, 403);
  assert.equal((await call('PATCH', `${url}/publish`, { published: true }, alice)).status, 200);
  assert.equal((await call('GET', '/posts?category=Technology&search=First')).data.posts.length, 1);
  assert.equal((await call('GET', '/posts?category=Finance')).data.posts.length, 0);
  const edited = await call('PUT', url, { ...draft, title: 'Edited blog', published: true }, alice);
  assert.equal(edited.data.post.title, 'Edited blog');
  assert.equal(edited.data.post.image, data.post.image);

  const comment = await call('POST', `${url}/comments`, { name: 'Guest', body: 'Nice' });
  assert.equal(comment.status, 201);
  const commentUrl = `/comments/${comment.data.comment.id}`;
  assert.equal((await call('GET', `${url}/comments`)).data.comments.length, 0);
  assert.equal((await call('PATCH', commentUrl, { approved: true }, bob)).status, 403);
  assert.equal((await call('DELETE', commentUrl, undefined, bob)).status, 403);
  assert.equal((await call('GET', '/admin/comments?approved=0', undefined, alice)).data.comments.length, 1);
  assert.equal((await call('PATCH', commentUrl, { approved: true }, alice)).status, 200);
  assert.equal((await call('GET', `${url}/comments`)).data.comments.length, 1);
  assert.deepStrictEqual({ ...(await call('GET', '/admin/dashboard', undefined, alice)).data.stats }, { blogs: 1, comments: 1, drafts: 0 });
  assert.equal((await call('GET', '/admin/dashboard')).status, 401);

  const demo = (await call('POST', '/auth/register', account('demo'))).cookie;
  const sample = (await call('POST', '/posts', { ...draft, published: true }, demo)).data.post;
  assert.equal((await call('GET', '/admin/posts', undefined, bob)).data.defaults.length, 1);
  assert.equal((await call('GET', '/admin/dashboard', undefined, bob)).data.defaults.length, 1);
  assert.equal((await call('GET', '/admin/posts', undefined, demo)).data.defaults.length, 0);
  assert.equal((await call('DELETE', `/posts/${sample.id}`, undefined, bob)).status, 403);
  await call('DELETE', `/posts/${sample.id}`, undefined, demo);

  assert.equal((await call('POST', '/subscribe', { email: 'a@example.com' })).status, 200);
  assert.equal((await call('POST', '/ai/generate', { title: 'My idea', category: 'Startup' }, alice)).data.source, 'template');

  assert.equal((await call('DELETE', url, undefined, alice)).status, 200);
  assert.equal(fs.readdirSync(uploadDir).length, 0);
  assert.equal((await call('DELETE', commentUrl, undefined, alice)).status, 404);
  await call('POST', '/auth/logout', undefined, alice);
  assert.equal((await call('POST', '/posts', draft, alice)).status, 401);
});
