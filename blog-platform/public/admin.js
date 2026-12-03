// Dashboard pages: each author manages their own blogs and the comments on them.
function blogTable(posts) {
  if (!posts.length) return el('p', { textContent: 'No blogs yet. Choose "Add blog" to write one.' });
  const rows = posts.map((p, i) => el('tr', {},
    el('td', { textContent: i + 1 }), el('td', {}, link(`#/post/${p.id}`, p.title)),
    el('td', { textContent: date(p.created_at) }), el('td', { textContent: p.published ? 'Published' : 'Draft' }),
    el('td', {}, el('div', { className: 'row' },
      actionButton(p.published ? 'Unpublish' : 'Publish', async () => { await api(`/posts/${p.id}/publish`, 'PATCH', { published: !p.published }); await render(); }, { className: 'plain' }),
      link(`#/admin/edit/${p.id}`, 'Edit'),
      actionButton('Delete', async () => { await api(`/posts/${p.id}`, 'DELETE'); await render(); }, { className: 'danger', question: 'Delete this blog and its comments?' })))));
  const head = el('tr', {}, ...['#', 'Blog title', 'Date', 'Status', 'Actions'].map((t) => el('th', { textContent: t })));
  return el('div', { className: 'card table' }, el('table', {}, el('thead', {}, head), el('tbody', {}, ...rows)));
}

function defaultTable(posts) {
  if (!posts.length) return [];
  const rows = posts.map((p, i) => el('tr', {},
    el('td', { textContent: i + 1 }), el('td', {}, link(`#/post/${p.id}`, p.title)),
    el('td', { textContent: p.category }), el('td', {}, link(`#/post/${p.id}`, 'View'))));
  const head = el('tr', {}, ...['#', 'Blog title', 'Category', 'Action'].map((t) => el('th', { textContent: t })));
  return [el('h2', { textContent: 'Default blogs' }),
    el('p', { className: 'meta', textContent: 'Sample blogs by the demo author. You can read and comment on them.' }),
    el('div', { className: 'card table' }, el('table', {}, el('thead', {}, head), el('tbody', {}, ...rows)))];
}

async function blogList() {
  const { posts, defaults } = await api('/admin/posts');
  return [el('h2', { textContent: 'My blogs' }), blogTable(posts), ...defaultTable(defaults)];
}

async function dashboard() {
  const { stats, latest, defaults } = await api('/admin/dashboard');
  return [el('div', { className: 'stats' }, ...[['Blogs', stats.blogs], ['Comments', stats.comments], ['Drafts', stats.drafts]]
    .map(([label, n]) => el('div', { className: 'card' }, el('strong', { textContent: n }), label))),
  el('h2', { textContent: 'My latest blogs' }), blogTable(latest), ...defaultTable(defaults)];
}

function richEditor(html) {
  const area = el('div', { className: 'editor', contentEditable: 'true', role: 'textbox', ariaLabel: 'Blog description' });
  area.innerHTML = html; // sanitised by the server
  const run = (command, value) => { area.focus(); document.execCommand(command, false, value); };
  const style = el('select', { ariaLabel: 'Text style' }, ...[['p', 'Normal'], ['h2', 'Heading'], ['h3', 'Sub heading']]
    .map(([value, textContent]) => el('option', { value, textContent })));
  style.onchange = () => run('formatBlock', style.value);
  const tools = [['B', 'bold'], ['I', 'italic'], ['U', 'underline'], ['1. List', 'insertOrderedList'], ['• List', 'insertUnorderedList'], ['Clear', 'removeFormat']]
    .map(([label, command]) => {
      const button = el('button', { type: 'button', className: 'plain', textContent: label });
      button.onmousedown = (e) => e.preventDefault(); // keeps the text selected
      button.onclick = () => run(command);
      return button;
    });
  const linkButton = el('button', { type: 'button', className: 'plain', textContent: 'Link' });
  linkButton.onmousedown = (e) => e.preventDefault();
  linkButton.onclick = () => { const url = prompt('Link address (https://...)'); if (url) run('createLink', url); };
  return { area, toolbar: el('div', { className: 'toolbar' }, style, ...tools, linkButton) };
}

const readFile = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(new Error('Could not read the image'));
  reader.readAsDataURL(file);
});

async function editor(id) {
  const post = id ? (await api(`/posts/${id}`)).post : {};
  if (id && post.user_id !== user.id) throw new Error('You can only edit your own blogs');
  let image = '';
  const preview = el('img', { className: 'preview', alt: 'Cover preview', hidden: !post.image });
  if (post.image) preview.src = post.image;
  const file = el('input', { type: 'file', accept: 'image/jpeg,image/png,image/webp' });
  file.onchange = async () => {
    const chosen = file.files[0];
    if (!chosen) return;
    if (chosen.size > 2 * 1024 * 1024) { file.value = ''; return alert('Choose an image of 2 MB or less'); }
    image = await readFile(chosen);
    preview.src = image;
    preview.hidden = false;
  };
  const { area, toolbar } = richEditor(post.content || '');
  const category = el('select', { name: 'category', required: true }, el('option', { value: '', textContent: 'Select category' }),
    ...['Technology', 'Startup', 'Lifestyle', 'Finance'].map((c) => el('option', { value: c, textContent: c })));
  category.value = post.category || '';
  const publish = el('input', { type: 'checkbox', name: 'published', checked: Boolean(post.published) });
  const note = el('p', { className: 'note', role: 'status' });
  const title = field('Blog title', 'title', { value: post.title || '' });
  const subtitle = field('Sub title', 'subtitle', { value: post.subtitle || '', required: false });
  const generate = actionButton('Generate with AI', async () => {
    if (area.textContent.trim() && !confirm('Replace the current description?')) return;
    note.textContent = 'Writing…';
    try {
      const result = await api('/ai/generate', 'POST', { title: title.lastChild.value, subtitle: subtitle.lastChild.value, category: category.value });
      area.innerHTML = result.html;
      note.textContent = result.source === 'ai' ? 'AI draft added. Check the facts before publishing.' : 'Starter outline added. Add an AI key (see README) for AI writing.';
    } catch (e) { note.textContent = ''; throw e; }
  }, { className: 'plain' });
  return [el('h2', { textContent: id ? 'Edit blog' : 'Add blog' }), el('div', { className: 'card' }, submitForm('', [
    el('label', {}, 'Cover image (JPG, PNG or WEBP, up to 2 MB)', file), preview, title, subtitle,
    el('strong', { textContent: 'Blog description' }), toolbar, area, generate, note,
    el('label', {}, 'Blog category', category), el('label', { className: 'row' }, publish, 'Publish now'),
  ], id ? 'Save changes' : 'Add blog', async (values) => {
    const body = { ...values, published: publish.checked, content: area.innerHTML, image: image || undefined };
    await api(id ? `/posts/${id}` : '/posts', id ? 'PUT' : 'POST', body);
    go('#/admin/blogs');
  }))];
}

async function commentList(filter) {
  const approved = filter === 'approved';
  const { comments } = await api(`/admin/comments?approved=${approved ? 1 : 0}`);
  const rows = comments.map((c) => el('tr', {},
    el('td', {}, el('p', { className: 'meta', textContent: `Blog: ${c.post_title}` }), el('strong', { textContent: c.name }), el('p', { className: 'body', textContent: c.body })),
    el('td', { textContent: date(c.created_at) }),
    el('td', {}, el('div', { className: 'row' },
      actionButton(approved ? 'Unapprove' : 'Approve', async () => { await api(`/comments/${c.id}`, 'PATCH', { approved: !approved }); await render(); }, { className: 'plain' }),
      actionButton('Delete', async () => { await api(`/comments/${c.id}`, 'DELETE'); await render(); }, { className: 'danger', question: 'Delete this comment?' })))));
  return [el('div', { className: 'row' }, el('h2', { textContent: 'Comments' }),
    link('#/admin/comments/approved', 'Approved', `chip${approved ? ' active' : ''}`),
    link('#/admin/comments', 'Not approved', `chip${approved ? '' : ' active'}`)),
  rows.length ? el('div', { className: 'card table' }, el('table', {}, el('tbody', {}, ...rows))) : el('p', { textContent: 'No comments here.' })];
}

async function adminView(section = '', extra) {
  let content;
  if (section === 'add') content = await editor();
  else if (section === 'edit') content = await editor(extra);
  else if (section === 'blogs') content = await blogList();
  else if (section === 'comments') content = await commentList(extra);
  else content = await dashboard();
  const side = el('nav', { className: 'side' }, ...[['', 'Dashboard'], ['add', 'Add blog'], ['blogs', 'Blog list'], ['comments', 'Comments']]
    .map(([key, label]) => link(`#/admin${key ? `/${key}` : ''}`, label, key === section ? 'active' : '')));
  return [el('div', { className: 'admin' }, side, el('section', {}, ...content))];
}

window.addEventListener('hashchange', render);
api('/auth/me').then((data) => { user = data.user; }).finally(render);
