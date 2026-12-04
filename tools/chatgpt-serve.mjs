import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const files = new Map([
  ['index.html', 'text/html; charset=utf-8'],
  ['style.css', 'text/css; charset=utf-8'],
  ['app.js', 'text/javascript; charset=utf-8'],
  ['timer.js', 'text/javascript; charset=utf-8'],
  ['audio.js', 'text/javascript; charset=utf-8'],
  ['storage.js', 'text/javascript; charset=utf-8'],
  ['wake-lock.js', 'text/javascript; charset=utf-8'],
  ['manifest.json', 'application/manifest+json'],
  ['sw.js', 'text/javascript; charset=utf-8'],
  ['icons/icon-192.png', 'image/png'],
  ['icons/icon-512.png', 'image/png'],
]);

const port = Number(process.argv[2] ?? 8000);
const folder = process.argv[3] ?? '';
if (folder && !/^[\w.-]+$/.test(folder)) throw new Error('Use a single directory name for the URL prefix.');
const basePath = folder ? `/${folder}/` : '/';

const server = createServer(async (request, response) => {
  const { pathname } = new URL(request.url, 'http://localhost');
  const file = pathname.startsWith(basePath) ? (pathname.slice(basePath.length) || 'index.html') : '';
  const contentType = files.get(file);
  if (!contentType) {
    response.writeHead(404).end();
    return;
  }

  try {
    const body = await readFile(new URL(`../${file}`, import.meta.url));
    response.writeHead(200, { 'Content-Type': contentType, 'Cache-Control': 'no-cache' }).end(body);
  } catch (error) {
    response.writeHead(error.code === 'ENOENT' ? 404 : 500).end();
  }
});

server.listen(port, '127.0.0.1', () => {
  console.log(`http://127.0.0.1:${server.address().port}${basePath}`);
});
