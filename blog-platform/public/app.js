const main = document.getElementById('main');
const nav = document.getElementById('nav');
let user = null;
let renderId = 0;

// Builds elements with text nodes, so names, titles and comments are never parsed as HTML.
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((child) => child || child === 0));
  return node;
}

async function api(path, method = 'GET', body) {
  const response = await fetch(`/api${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body && JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}

const date = (value) => new Date(value).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
function ago(value) {
  const minutes = Math.floor((Date.now() - new Date(value)) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} h ago`;
  return date(value);
}
const link = (href, label, className = '') => el('a', { href, textContent: label, className });
const go = (hash) => (location.hash === hash ? render() : (location.hash = hash));
const cover = (post) => (post.image
  ? el('img', { src: post.image, alt: '', className: 'cover' })
  : el('div', { className: `cover ${post.category}`, textContent: post.category }));

function actionButton(label, action, { className = '', question } = {}) {
  const button = el('button', { textContent: label, className, type: 'button' });
  button.onclick = async () => {
    if (question && !confirm(question)) return;
    button.disabled = true;
    try { await action(); } catch (e) { alert(e.message); }
    button.disabled = false;
  };
  return button;
}

function submitForm(className, children, submitLabel, onSubmit) {
  const message = el('p', { className: 'error', role: 'alert' });
  const button = el('button', { textContent: submitLabel });
  const node = el('form', { className }, ...children, button, message);
  node.onsubmit = async (event) => {
    event.preventDefault();
    button.disabled = true;
    message.textContent = '';
    message.className = 'error';
    try {
      const done = await onSubmit(Object.fromEntries(new FormData(node)), node);
      if (done) { message.className = 'note'; message.textContent = done; }
    } catch (e) {
      message.textContent = e.message;
    }
    button.disabled = false;
  };
  return node;
}

function field(label, name, { type = 'text', value = '', rows, required = true } = {}) {
  const input = el(rows ? 'textarea' : 'input', { name, required });
  if (rows) input.rows = rows; else input.type = type;
  input.value = value;
  return el('label', {}, label, input);
}

function renderNav() {
  if (!user) return nav.replaceChildren(link('#/login', 'Login →', 'button'), link('#/register', 'Register'));
  nav.replaceChildren(el('span', { textContent: `Hi, ${user.username}` }), link('#/admin', 'Dashboard'),
    actionButton('Logout', async () => { await api('/auth/logout', 'POST'); user = null; go('#/'); }));
}

async function homeView(query) {
  const params = new URLSearchParams(query);
  const search = params.get('search') || '';
  const category = params.get('category') || '';
  const data = await api(`/posts?${params}`);
  const to = (changes) => `#/?${new URLSearchParams({ search, category, page: 1, ...changes })}`;
  const input = el('input', { type: 'search', placeholder: 'Search for blogs', value: search, ariaLabel: 'Search for blogs' });
  const searchForm = el('form', { className: 'search' }, input, el('button', { textContent: 'Search' }));
  searchForm.onsubmit = (e) => { e.preventDefault(); go(to({ search: input.value })); };
  const heading = el('h1', {}, 'Your own ', el('span', { textContent: 'blogging' }), ' platform.');
  const hero = el('section', { className: 'hero' },
    el('span', { className: 'pill', textContent: 'New: writing assistant in the editor ✦' }), heading,
    el('p', { textContent: 'A space to think out loud and share what matters. One line or a thousand, your story starts here.' }),
    searchForm);
  const chips = el('div', { className: 'chips' }, ...['', ...data.categories].map((name) =>
    link(to({ category: name }), name || 'All', `chip${name === category ? ' active' : ''}`)));
  const cards = data.posts.map((p) => el('a', { href: `#/post/${p.id}`, className: 'blog' }, cover(p),
    el('div', { className: 'info' }, el('span', { className: 'tag', textContent: p.category }),
      el('h2', { textContent: p.title }), el('p', { className: 'meta', textContent: p.subtitle || p.excerpt }))));
  const pager = el('div', { className: 'row' },
    data.page > 1 && link(to({ page: data.page - 1 }), '← Newer'),
    el('span', { textContent: `Page ${data.page} of ${data.pages}` }),
    data.page < data.pages && link(to({ page: data.page + 1 }), 'Older →'));
  const newsletter = el('section', { className: 'newsletter' }, el('h2', { textContent: 'Never miss a blog!' }),
    el('p', { className: 'meta', textContent: 'Join the list for new blogs and updates.' }),
    submitForm('subscribe', [el('input', { name: 'email', type: 'email', required: true, placeholder: 'Enter your email', ariaLabel: 'Email' })],
      'Subscribe', async (values, node) => { await api('/subscribe', 'POST', values); node.reset(); return 'You are on the list.'; }));
  return [hero, chips, cards.length ? el('div', { className: 'grid' }, ...cards) : el('p', { className: 'center', textContent: 'No blogs found.' }), pager, newsletter];
}

async function postView(id) {
  const [{ post }, { comments }] = await Promise.all([api(`/posts/${id}`), api(`/posts/${id}/comments`)]);
  const body = el('div');
  body.innerHTML = post.content; // sanitised by the server before it is stored
  const items = comments.map((c) => el('div', { className: 'card' },
    el('strong', { textContent: c.name }), el('p', { className: 'body', textContent: c.body }),
    el('p', { className: 'meta', textContent: ago(c.created_at) }),
    user && (user.id === c.user_id || user.id === c.post_owner)
      && actionButton('Delete', async () => { await api(`/comments/${c.id}`, 'DELETE'); await render(); }, { className: 'danger', question: 'Delete this comment?' })));
  const form = submitForm('', [!user && field('Name', 'name'), field('Comment', 'body', { rows: 5 })].filter(Boolean), 'Submit',
    async (values, node) => {
      const { comment } = await api(`/posts/${id}/comments`, 'POST', values);
      node.reset();
      if (comment.approved) return render();
      return 'Thanks. Your comment will appear after the author approves it.';
    });
  const url = encodeURIComponent(location.href);
  const share = [['Facebook', `https://www.facebook.com/sharer/sharer.php?u=${url}`], ['X', `https://twitter.com/intent/tweet?url=${url}`],
    ['LinkedIn', `https://www.linkedin.com/sharing/share-offsite/?url=${url}`]]
    .map(([name, href]) => el('a', { href, textContent: name, target: '_blank', rel: 'noopener noreferrer', className: 'pill' }));
  return [el('article', { className: 'article' },
    el('div', { className: 'center' }, el('p', { className: 'meta', textContent: `${post.published ? 'Published on' : 'Draft created on'} ${date(post.created_at)}` }),
      el('h1', { className: 'title', textContent: post.title }), el('p', { textContent: post.subtitle }),
      el('span', { className: 'pill', textContent: post.author })),
    cover(post), body,
    el('h2', { textContent: `Comments (${comments.length})` }), ...items,
    el('h3', { textContent: 'Add your comment' }), form,
    el('h3', { textContent: 'Share this article' }), el('div', { className: 'row' }, ...share))];
}

function authView(mode) {
  const register = mode === 'register';
  const fields = [register && field('Username', 'username'), field('Email', 'email', { type: 'email' }),
    field('Password', 'password', { type: 'password' })].filter(Boolean);
  return [el('div', { className: 'card narrow' }, el('h1', { textContent: register ? 'Create account' : 'Login' }),
    submitForm('', fields, register ? 'Register' : 'Login', async (values) => {
      user = (await api(`/auth/${mode}`, 'POST', values)).user;
      go('#/admin');
    }))];
}

async function render() {
  const current = ++renderId;
  const [path, query] = location.hash.slice(1).split('?');
  const [, page, a, b] = (path || '/').split('/');
  let nodes;
  try {
    renderNav();
    document.getElementById('footer').hidden = page === 'admin';
    document.getElementById('footer').style.display = page === 'admin' ? 'none' : '';
    if (page === 'post') nodes = await postView(a);
    else if (page === 'login' || page === 'register') nodes = authView(page);
    else if (page === 'admin') nodes = user ? await adminView(a, b) : authView('login');
    else nodes = await homeView(query);
  } catch (e) {
    nodes = [el('p', { className: 'error', textContent: e.message })];
  }
  if (current === renderId) main.replaceChildren(...nodes);
}

const themeSelect = document.getElementById('theme');
function setTheme(name) {
  themeSelect.value = name;
  if (!themeSelect.value) themeSelect.value = 'violet';
  document.documentElement.dataset.theme = themeSelect.value;
  try { localStorage.setItem('theme', themeSelect.value); } catch {}
}
themeSelect.onchange = () => setTheme(themeSelect.value);
let savedTheme = 'violet';
try { savedTheme = localStorage.getItem('theme') || savedTheme; } catch {}
setTheme(savedTheme);
