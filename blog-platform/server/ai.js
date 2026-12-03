const { HttpError } = require('./http');
const { sanitize } = require('./content');

const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

function outline(title, category) {
  return `<p>Introduce <strong>${escape(title)}</strong> and why it matters to ${category.toLowerCase()} readers.</p>
<h2>1. The problem</h2><p>Describe the situation your reader is facing.</p>
<h2>2. Key ideas</h2><ul><li>First idea</li><li>Second idea</li><li>Third idea</li></ul>
<h2>3. Conclusion</h2><p>Summarise and suggest a next step.</p>`;
}

async function generate(title, subtitle, category) {
  const key = process.env.AI_API_KEY;
  if (!key) return { source: 'template', html: outline(title, category) };
  const response = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({
      model: process.env.AI_MODEL || 'claude-haiku-5-5',
      max_tokens: 2000,
      messages: [{ role: 'user', content: `Write a ${category} blog article titled "${title}". Sub title: "${subtitle}". Reply with only simple HTML using p, h2, ul, ol, li and strong tags.` }],
    }),
    signal: AbortSignal.timeout(60000),
  }).catch(() => null);
  if (!response?.ok) throw new HttpError(502, 'The AI service could not be reached. Check your API key and model');
  const data = await response.json();
  const html = data.content.filter((block) => block.type === 'text').map((block) => block.text).join('')
    .replace(/```(html)?/g, '').trim();
  return { source: 'ai', html: sanitize(html) };
}

module.exports = { generate };
