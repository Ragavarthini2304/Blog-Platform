const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { HttpError } = require('./http');

const ALLOWED = new Set(['p', 'div', 'h2', 'h3', 'strong', 'b', 'em', 'i', 'u', 'a', 'ol', 'ul', 'li', 'br']);
const escapeText = (s) => s.replace(/&(?!(#\d+|#x[\da-f]+|[a-z]+\d*);)/gi, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Rebuilds editor HTML from scratch: only listed tags survive, and only links keep an attribute.
function sanitize(html) {
  const open = [];
  let out = '';
  const parts = String(html).replace(/<(script|style)\b[\s\S]*?<\/\1\s*>/gi, '').split(/(<[^<>]*>)/);
  parts.forEach((part, index) => {
    if (index % 2 === 0) { out += escapeText(part); return; }
    const match = /^<(\/?)([a-z][a-z0-9]*)(?=[\s/>])/i.exec(part);
    const tag = match && match[2].toLowerCase();
    if (!tag || !ALLOWED.has(tag)) return;
    if (tag === 'br') { out += '<br>'; return; }
    if (match[1]) {
      const at = open.lastIndexOf(tag);
      if (at >= 0) while (open.length > at) out += `</${open.pop()}>`;
      return;
    }
    let attributes = '';
    if (tag === 'a') {
      const href = /\shref\s*=\s*"([^"]*)"/i.exec(part)?.[1].replace(/&amp;/g, '&');
      if (href && /^(https?:\/\/|mailto:)/i.test(href)) {
        const safe = href.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
        attributes = ` href="${safe}" target="_blank" rel="noopener noreferrer"`;
      }
    }
    open.push(tag);
    out += `<${tag}${attributes}>`;
  });
  while (open.length) out += `</${open.pop()}>`;
  return out;
}

const plainText = (html) => html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<')
  .replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();

const SIGNATURES = {
  jpg: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  png: (b) => b.subarray(0, 8).toString('hex') === '89504e470d0a1a0a',
  webp: (b) => b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP',
};

function saveImage(dir, dataUrl) {
  const match = /^data:image\/(?:jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl));
  const bytes = match && Buffer.from(match[1], 'base64');
  const type = bytes && Object.keys(SIGNATURES).find((name) => SIGNATURES[name](bytes));
  if (!type) throw new HttpError(400, 'Image must be a JPG, PNG or WEBP file');
  if (bytes.length > 2 * 1024 * 1024) throw new HttpError(413, 'Image must be 2 MB or smaller');
  const name = `${crypto.randomBytes(16).toString('hex')}.${type}`;
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, name), bytes);
  return `/uploads/${name}`;
}

function removeImage(dir, url) {
  if (url) fs.rmSync(path.join(dir, path.basename(url)), { force: true });
}

module.exports = { sanitize, plainText, saveImage, removeImage };
