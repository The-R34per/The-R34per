import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { renderAll, cardHtml } from './render.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const PORT = Number(process.env.PORT) || 4173;
const MIME = { '.svg': 'image/svg+xml', '.md': 'text/markdown; charset=utf-8', '.html': 'text/html; charset=utf-8' };

const { specs, rows } = await renderAll();
const byId = new Map(specs.map((s) => [s.id, s]));

function section(mode) {
  return rows
    .map((row) => `<p align="center">\n${row.items.map((id) => cardHtml(byId.get(id), row.width, mode)).join('\n')}\n</p>`)
    .join('\n');
}

const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Profile README preview</title>
<style>
  body { margin: 0; padding: 24px; background: #5a5a5a; font-family: -apple-system, "Segoe UI", Helvetica, Arial, sans-serif; }
  .label { width: 830px; margin: 0 auto 8px; color: #fff; font-size: 14px; }
  .readme { width: 830px; box-sizing: border-box; margin: 0 auto 32px; padding: 24px 16px; }
  .light { background: #ffffff; }
  .dark { background: #0d1117; }
  .readme img { max-width: 100%; height: auto; vertical-align: top; }
  .readme p { margin: 0 0 16px; }
  .readme p:last-child { margin-bottom: 0; }
</style>
</head>
<body>
<div class="label">Light mode, GitHub README width (830px)</div>
<div class="readme light">
${section('object-light')}
</div>
<div class="label">Dark mode, GitHub README width (830px)</div>
<div class="readme dark">
${section('object-dark')}
</div>
</body>
</html>
`;

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  if (url.pathname === '/') {
    res.writeHead(200, { 'content-type': MIME['.html'] });
    res.end(page);
    return;
  }
  const file = path.join(ROOT, decodeURIComponent(url.pathname));
  if (!file.startsWith(ROOT)) {
    res.writeHead(403);
    res.end('forbidden');
    return;
  }
  try {
    const data = await readFile(file);
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] ?? 'application/octet-stream' });
    res.end(data);
  } catch {
    res.writeHead(404);
    res.end('not found');
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Preview running at http://localhost:${PORT}/`);
});
